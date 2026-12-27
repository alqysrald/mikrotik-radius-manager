import logging
from typing import Any, Dict, List, Optional
import routeros_api

logger = logging.getLogger(__name__)


class MikroTikAdapter:
    """
    Universal MikroTik RouterOS Compatibility Adapter.
    Supports RouterOS v5, v6 (<6.43 legacy MD5 login & >=6.43 plaintext login),
    and RouterOS v7+ over the Binary API (8728 / 8729 SSL).
    """

    def __init__(
        self,
        host: str,
        username: str,
        password: str,
        port: int = 8728,
        use_ssl: bool = False,
    ):
        self.host = host
        self.username = username
        self.password = password
        self.port = port
        self.use_ssl = use_ssl

    def _connect(self, plaintext_login: bool = True):
        pool = routeros_api.RouterOsApiPool(
            self.host,
            username=self.username,
            password=self.password,
            port=self.port,
            use_ssl=self.use_ssl,
            plaintext_login=plaintext_login,
        )
        api = pool.get_api()
        return pool, api

    def _with_api(self, fn):
        """
        Try modern plaintext login first (RouterOS v6.43+ and v7+),
        automatically falling back to legacy challenge-response login (v5 / v6 <6.43).
        """
        last_err = None
        for plaintext in (True, False):
            pool = None
            try:
                pool, api = self._connect(plaintext_login=plaintext)
                return fn(api)
            except Exception as exc:
                last_err = exc
                logger.debug(
                    "RouterOS login attempt (plaintext=%s) failed for %s: %s",
                    plaintext,
                    self.host,
                    exc,
                )
            finally:
                if pool is not None:
                    try:
                        pool.disconnect()
                    except Exception:
                        pass
        raise ConnectionError(f"تعذر الاتصال بالراوتر {self.host}: {last_err}")

    def test_connection(self) -> Dict[str, Any]:
        """Test API connectivity and detect RouterOS version & system resources."""
        def _query(api):
            res = api.get_resource("/system/resource").get()
            identity = api.get_resource("/system/identity").get()
            info = res[0] if res else {}
            ident = identity[0].get("name", "") if identity else ""
            return {
                "connected": True,
                "identity": ident,
                "version": info.get("version", "unknown"),
                "board_name": info.get("board-name", ""),
                "architecture": info.get("architecture-name", ""),
                "uptime": info.get("uptime", ""),
                "cpu_load": info.get("cpu-load", "0"),
                "free_memory": info.get("free-memory", "0"),
                "total_memory": info.get("total-memory", "0"),
            }

        return self._with_api(_query)

    def get_active_hotspot_users(self) -> List[Dict[str, Any]]:
        def _query(api):
            return api.get_resource("/ip/hotspot/active").get()

        return self._with_api(_query)

    def get_active_pppoe_users(self) -> List[Dict[str, Any]]:
        def _query(api):
            return api.get_resource("/ppp/active").get()

        return self._with_api(_query)

    def disconnect_user_via_api(self, username: str, service_type: str = "both") -> int:
        """
        Fallback disconnect via RouterOS Binary API (works on v5, v6, v7)
        in case RADIUS CoA/DM port 3799 is firewalled.
        """
        removed = 0

        def _kick(api):
            nonlocal removed
            if service_type in ("hotspot", "both"):
                hs = api.get_resource("/ip/hotspot/active")
                for item in hs.get(user=username):
                    hs.remove(id=item["id"])
                    removed += 1
            if service_type in ("pppoe", "both"):
                ppp = api.get_resource("/ppp/active")
                for item in ppp.get(name=username):
                    ppp.remove(id=item["id"])
                    removed += 1
            return removed

        return self._with_api(_kick)

    def fetch_user_manager_users(self) -> List[Dict[str, Any]]:
        """
        Fetch users from MikroTik's built-in User Manager on both:
        - RouterOS v7+ (/user-manager/user)
        - RouterOS v6 (/tool/user-manager/user)
        """
        def _query(api):
            for path in ("/user-manager/user", "/tool/user-manager/user"):
                try:
                    rows = api.get_resource(path).get()
                    normalized = []
                    for r in rows:
                        uname = r.get("name") or r.get("username")
                        if not uname:
                            continue
                        normalized.append({
                            "username": uname,
                            "password": r.get("password", uname),
                            "mac_address": r.get("caller-id") or None,
                            "disabled": str(r.get("disabled", "false")).lower() == "true",
                            "comment": r.get("comment", ""),
                        })
                    return normalized
                except Exception:
                    continue
            raise RuntimeError("لم يتم العثور على حزمة User Manager في هذا الراوتر")

        return self._with_api(_query)

    def fetch_interface_traffic(self, interface: str = "ether1") -> Dict[str, Any]:
        """Fetch real-time Rx/Tx bps from RouterOS /interface/monitor-traffic."""
        def _query(api):
            res = api.get_resource("/interface").call(
                "monitor-traffic", {"interface": interface, "once": ""}
            )
            row = res[0] if res else {}
            return {
                "interface": interface,
                "rx_bps": int(row.get("rx-bits-per-second", 0)),
                "tx_bps": int(row.get("tx-bits-per-second", 0)),
            }

        return self._with_api(_query)

    @staticmethod
    def generate_setup_script(
        radius_server_ip: str,
        radius_secret: str,
        coa_port: int = 3799,
        service_mode: str = "both",
        routeros_major: str = "all",
    ) -> Dict[str, str]:
        """
        Generate copy-paste RouterOS CLI scripts for v6 and v7+.
        """
        common_radius = f"""# 1. إضافة سيرفر الراديوس (يعمل على v6 و v7)
/radius
add address={radius_server_ip} secret="{radius_secret}" service=hotspot,ppp timeout=3000ms

# 2. تفعيل استقبال أوامر الفصل وتعديل السرعة (CoA / Disconnect)
/radius incoming
set accept=yes port={coa_port}
"""
        hotspot_v6_v7 = """# 3. تفعيل الراديوس في بروفايلات الهوتسبوت
/ip hotspot profile
set [find] use-radius=yes radius-accounting=yes radius-interim-update=00:05:00
"""
        ppp_v6_v7 = """# 4. تفعيل الراديوس في PPPoE
/ppp aaa
set use-radius=yes accounting=yes interim-update=00:05:00
"""
        api_enable = """# 5. تفعيل API المايكروتيك للتحكم المباشر (اختياري وموصى به)
/ip service
set api disabled=no port=8728
"""
        v6_script = common_radius
        if service_mode in ("hotspot", "both"):
            v6_script += "\n" + hotspot_v6_v7
        if service_mode in ("pppoe", "both"):
            v6_script += "\n" + ppp_v6_v7
        v6_script += "\n" + api_enable

        # RouterOS v7 uses identical /radius & /ppp aaa syntax, plus optional /ip/hotspot/profile
        v7_script = v6_script + """
# ملاحظة خاصة بـ RouterOS v7:
# تأكد من السماح بالاتصال من سيرفر الراديوس في الجدار الناري إذا كان مفعلاً:
/ip firewall filter
add chain=input protocol=udp dst-port=3799 src-address=""" + radius_server_ip + """ action=accept comment="Allow RADIUS CoA" place-before=0

# (اختياري) ربط WireGuard VPN إذا كان الراوتر خلف NAT بدون IP عام ثابت:
# 1. أنشئ عميلاً في لوحة WireGuard (منفذ 51821) وانسخ المفاتيح:
# /interface wireguard add listen-port=51820 name=wg-radius private-key="YOUR_CLIENT_PRIVATE_KEY"
# /interface wireguard peers add allowed-address=10.8.0.0/24 endpoint-address=""" + radius_server_ip + """ endpoint-port=51820 interface=wg-radius persistent-keepalive=25s public-key="SERVER_PUBLIC_KEY"
# /ip address add address=10.8.0.2/24 interface=wg-radius
"""
        return {
            "v6": v6_script.strip(),
            "v7": v7_script.strip(),
        }
