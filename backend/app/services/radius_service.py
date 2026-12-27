import logging
from datetime import datetime, timedelta, timezone
from typing import Optional
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from pyrad.client import Client
from pyrad.dictionary import Dictionary
from pyrad import packet

from app.models import (
    Profile,
    RadCheck,
    RadGroupCheck,
    RadGroupReply,
    RadReply,
    RadUserGroup,
    Voucher,
)

logger = logging.getLogger(__name__)

# Minimal inline RADIUS dictionary for CoA / Disconnect (RFC 5176 + MikroTik VSA)
MIKROTIK_DICT_STR = """
ATTRIBUTE User-Name 1 string
ATTRIBUTE NAS-IP-Address 4 ipaddr
ATTRIBUTE Acct-Session-Id 44 string
VENDOR Mikrotik 14988
BEGIN-VENDOR Mikrotik
ATTRIBUTE Mikrotik-Rate-Limit 8 string
END-VENDOR Mikrotik
"""


def _build_rad_dictionary() -> Dictionary:
    import io
    return Dictionary(io.StringIO(MIKROTIK_DICT_STR))


class RadiusService:
    """Handles syncing profiles/vouchers to FreeRADIUS SQL tables and sending CoA/DM packets."""

    @staticmethod
    async def sync_profile_to_radius(db: AsyncSession, profile: Profile) -> None:
        group_name = f"profile_{profile.id}"

        # Clear existing group rules
        await db.execute(delete(RadGroupCheck).where(RadGroupCheck.groupname == group_name))
        await db.execute(delete(RadGroupReply).where(RadGroupReply.groupname == group_name))

        # Group Checks
        if profile.simultaneous_use:
            db.add(
                RadGroupCheck(
                    groupname=group_name,
                    attribute="Simultaneous-Use",
                    op=":=",
                    value=str(profile.simultaneous_use),
                )
            )

        # Group Replies (MikroTik Attributes)
        if profile.rate_limit:
            db.add(
                RadGroupReply(
                    groupname=group_name,
                    attribute="Mikrotik-Rate-Limit",
                    op="=",
                    value=profile.rate_limit,
                )
            )
        if profile.session_timeout:
            db.add(
                RadGroupReply(
                    groupname=group_name,
                    attribute="Session-Timeout",
                    op="=",
                    value=str(profile.session_timeout),
                )
            )
        if profile.idle_timeout:
            db.add(
                RadGroupReply(
                    groupname=group_name,
                    attribute="Idle-Timeout",
                    op="=",
                    value=str(profile.idle_timeout),
                )
            )
        if profile.data_limit_mb:
            total_bytes = profile.data_limit_mb * 1024 * 1024
            db.add(
                RadGroupReply(
                    groupname=group_name,
                    attribute="Mikrotik-Total-Limit",
                    op="=",
                    value=str(total_bytes),
                )
            )
        if profile.ip_pool:
            db.add(
                RadGroupReply(
                    groupname=group_name,
                    attribute="Framed-Pool",
                    op="=",
                    value=profile.ip_pool,
                )
            )

        # Interim accounting update every 5 minutes
        db.add(
            RadGroupReply(
                groupname=group_name,
                attribute="Acct-Interim-Interval",
                op="=",
                value="300",
            )
        )
        await db.flush()

    @staticmethod
    async def sync_voucher_to_radius(db: AsyncSession, voucher: Voucher) -> None:
        # Clear previous entries for this username
        await db.execute(delete(RadCheck).where(RadCheck.username == voucher.username))
        await db.execute(delete(RadReply).where(RadReply.username == voucher.username))
        await db.execute(delete(RadUserGroup).where(RadUserGroup.username == voucher.username))

        if voucher.status in ("disabled", "expired"):
            # Reject disabled/expired users
            db.add(
                RadCheck(
                    username=voucher.username,
                    attribute="Auth-Type",
                    op=":=",
                    value="Reject",
                )
            )
            await db.flush()
            return

        # Password
        db.add(
            RadCheck(
                username=voucher.username,
                attribute="Cleartext-Password",
                op=":=",
                value=voucher.password,
            )
        )

        # MAC Binding if already bound
        if voucher.bind_mac and voucher.mac_address:
            db.add(
                RadCheck(
                    username=voucher.username,
                    attribute="Calling-Station-Id",
                    op="==",
                    value=voucher.mac_address,
                )
            )

        # Expiration if set
        if voucher.expires_at:
            exp_str = voucher.expires_at.strftime("%d %b %Y %H:%M:%S")
            db.add(
                RadCheck(
                    username=voucher.username,
                    attribute="Expiration",
                    op=":=",
                    value=exp_str,
                )
            )

        # Link to profile group
        db.add(
            RadUserGroup(
                username=voucher.username,
                groupname=f"profile_{voucher.profile_id}",
                priority=1,
            )
        )
        await db.flush()

    @staticmethod
    async def remove_voucher_from_radius(db: AsyncSession, username: str) -> None:
        await db.execute(delete(RadCheck).where(RadCheck.username == username))
        await db.execute(delete(RadReply).where(RadReply.username == username))
        await db.execute(delete(RadUserGroup).where(RadUserGroup.username == username))
        await db.flush()

    @staticmethod
    def send_disconnect_packet(
        nas_ip: str,
        secret: str,
        username: str,
        acct_session_id: Optional[str] = None,
        coa_port: int = 3799,
    ) -> bool:
        """Send RADIUS Disconnect-Request (RFC 5176) to MikroTik on UDP 3799."""
        try:
            client = Client(
                server=nas_ip,
                coaport=coa_port,
                secret=secret.encode("utf-8"),
                dict=_build_rad_dictionary(),
            )
            client.timeout = 3
            req = client.CreateCoAPacket(code=packet.DisconnectRequest)
            req["User-Name"] = username
            req["NAS-IP-Address"] = nas_ip
            if acct_session_id:
                req["Acct-Session-Id"] = acct_session_id

            reply = client.SendPacket(req)
            return reply.code == packet.DisconnectACK
        except Exception as exc:
            logger.warning("RADIUS Disconnect failed for %s@%s: %s", username, nas_ip, exc)
            return False

    @staticmethod
    def send_coa_rate_limit(
        nas_ip: str,
        secret: str,
        username: str,
        rate_limit: str,
        acct_session_id: Optional[str] = None,
        coa_port: int = 3799,
    ) -> bool:
        """Send RADIUS CoA-Request to update user speed live without disconnecting."""
        try:
            client = Client(
                server=nas_ip,
                coaport=coa_port,
                secret=secret.encode("utf-8"),
                dict=_build_rad_dictionary(),
            )
            client.timeout = 3
            req = client.CreateCoAPacket(code=packet.CoARequest)
            req["User-Name"] = username
            req["NAS-IP-Address"] = nas_ip
            if acct_session_id:
                req["Acct-Session-Id"] = acct_session_id
            req["Mikrotik-Rate-Limit"] = rate_limit

            reply = client.SendPacket(req)
            return reply.code == packet.CoAACK
        except Exception as exc:
            logger.warning("RADIUS CoA failed for %s@%s: %s", username, nas_ip, exc)
            return False
