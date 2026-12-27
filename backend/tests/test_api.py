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

        # 9. Export PDF with QR Code (A4 & Thermal)
        batches = (await client.get("/api/vouchers/batches", headers=headers)).json()
        batch_id = batches[0]["id"]
        pdf_a4 = await client.get(
            f"/api/vouchers/batches/{batch_id}/export-pdf?layout=a4",
            headers=headers,
        )
        assert pdf_a4.status_code == 200
        assert pdf_a4.headers["content-type"] == "application/pdf"
        assert pdf_a4.content.startswith(b"%PDF")

        pdf_thermal = await client.get(
            f"/api/vouchers/batches/{batch_id}/export-pdf?layout=thermal",
            headers=headers,
        )
        assert pdf_thermal.status_code == 200
        assert pdf_thermal.content.startswith(b"%PDF")

        # 10. Resellers & POS: create, topup, generate batch with auto-deduction, report
        res_create = await client.post(
            "/api/resellers",
            headers=headers,
            json={
                "username": "pos_sanaa",
                "full_name": "نقطة بيع صنعاء",
                "password": "pos_password",
                "balance": 10000.0,
                "commission_rate": 10.0,
            },
        )
        assert res_create.status_code == 200
        reseller_id = res_create.json()["id"]

        res_login = await client.post(
            "/api/auth/login",
            data={"username": "pos_sanaa", "password": "pos_password"},
        )
        assert res_login.status_code == 200
        res_headers = {"Authorization": f"Bearer {res_login.json()['access_token']}"}

        # Generate 2 cards of price 500 = 1000 gross, 10% commission -> 900 deducted
        pos_batch = await client.post(
            "/api/vouchers/batches/generate",
            headers=res_headers,
            json={
                "batch_name": "POS Batch",
                "profile_id": profile_id,
                "quantity": 2,
                "prefix": "POS-",
                "code_length": 8,
            },
        )
        assert pos_batch.status_code == 200

        rep = await client.get(f"/api/resellers/{reseller_id}/report", headers=headers)
        assert rep.status_code == 200
        rep_data = rep.json()
        assert rep_data["balance"] == 9100.0
        assert rep_data["estimated_profit"] == 100.0

        # 11. Settings API
        set_res = await client.put(
            "/api/settings",
            headers=headers,
            json={
                "telegram_bot_token": "123:test",
                "telegram_chat_id": "999",
                "hotspot_login_url": "http://wifi.local/login",
            },
        )
        assert set_res.status_code == 200
        assert set_res.json()["hotspot_login_url"] == "http://wifi.local/login"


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
