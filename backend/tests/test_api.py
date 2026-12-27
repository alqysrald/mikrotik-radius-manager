import pytest
from httpx import ASGITransport, AsyncClient
from app.main import app, seed_default_admin
from app.database import init_db
from app.services.mikrotik_adapter import MikroTikAdapter


@pytest.mark.asyncio
async def test_full_radius_manager_flow():
    await init_db()
    await seed_default_admin()

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        # 1. Health check
        h = await client.get("/health")
        assert h.status_code == 200
        assert h.json()["status"] == "ok"

        # 2. Login
        login_res = await client.post(
            "/api/auth/login",
            data={"username": "admin", "password": "admin123"},
        )
        assert login_res.status_code == 200
        token = login_res.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # 3. Create MikroTik Router (NAS)
        router_res = await client.post(
            "/api/routers",
            headers=headers,
            json={
                "name": "Main-RB4011",
                "ip_address": "10.0.0.1",
                "api_port": 8728,
                "api_username": "admin",
                "api_password": "",
                "radius_secret": "testing123",
                "coa_port": 3799,
                "service_mode": "both",
            },
        )
        assert router_res.status_code == 200
        router_id = router_res.json()["id"]

        # 4. Generate Setup Script for v6 & v7
        script_res = await client.get(
            f"/api/routers/{router_id}/setup-script?radius_server_ip=10.0.0.10",
            headers=headers,
        )
        assert script_res.status_code == 200
        scripts = script_res.json()
        assert "/radius" in scripts["v6"]
        assert "/ppp aaa" in scripts["v6"]
        assert "/ip firewall filter" in scripts["v7"]

        # 5. Create Profile (Hotspot + PPPoE)
        prof_res = await client.post(
            "/api/profiles",
            headers=headers,
            json={
                "name": "4M-Daily",
                "service_type": "both",
                "rate_limit": "2M/4M",
                "session_timeout": 86400,
                "idle_timeout": 300,
                "data_limit_mb": 2048,
                "validity_days": 1,
                "simultaneous_use": 1,
                "price": 500,
            },
        )
        assert prof_res.status_code == 200
        profile_id = prof_res.json()["id"]

        # 6. Generate Voucher Batch
        batch_res = await client.post(
            "/api/vouchers/batches/generate",
            headers=headers,
            json={
                "batch_name": "Test Batch",
                "profile_id": profile_id,
                "quantity": 10,
                "prefix": "YM-",
                "code_length": 8,
                "code_type": "digits",
                "same_password": True,
                "service_type": "hotspot",
                "bind_mac": True,
            },
        )
        assert batch_res.status_code == 200
        vouchers = batch_res.json()
        assert len(vouchers) == 10
        assert vouchers[0]["username"].startswith("YM-")

        # 7. Create Single PPPoE Subscriber
        pppoe_res = await client.post(
            "/api/vouchers/single",
            headers=headers,
            json={
                "username": "ahmed_pppoe",
                "password": "secret_pass",
                "profile_id": profile_id,
                "service_type": "pppoe",
                "customer_name": "أحمد علي",
                "customer_phone": "770000000",
            },
        )
        assert pppoe_res.status_code == 200
        assert pppoe_res.json()["service_type"] == "pppoe"

        # 8. Dashboard Stats
        stats_res = await client.get("/api/dashboard/stats", headers=headers)
        assert stats_res.status_code == 200
        stats = stats_res.json()
        assert stats["routers_count"] >= 1
        assert stats["profiles_count"] >= 1
        assert stats["vouchers_total"] >= 11


def test_setup_script_generator():
    scripts = MikroTikAdapter.generate_setup_script(
        radius_server_ip="192.168.88.10",
        radius_secret="mysecret",
        coa_port=3799,
        service_mode="both",
    )
    assert "address=192.168.88.10" in scripts["v6"]
    assert "use-radius=yes" in scripts["v6"]
    assert "dst-port=3799" in scripts["v7"]
