import asyncio
from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth_utils import get_current_user
from app.database import AsyncSessionLocal, get_db
from app.models import AdminUser, MikroTikRouter, RadAcct
from app.schemas import ActiveSessionOut, CoASpeedRequest, DisconnectRequest
from app.services.mikrotik_adapter import MikroTikAdapter
from app.services.radius_service import RadiusService

router = APIRouter(prefix="/api/sessions", tags=["Active Sessions & CoA"])


@router.get("/active", response_model=List[ActiveSessionOut])
async def list_active_sessions(
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(get_current_user),
):
    res = await db.execute(
        select(RadAcct)
        .where(RadAcct.acctstoptime.is_(None))
        .order_by(RadAcct.acctstarttime.desc())
    )
    return res.scalars().all()


@router.get("/live/{router_id}")
async def get_live_router_sessions(
    router_id: int,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(get_current_user),
):
    """Fetch active Hotspot & PPPoE sessions directly from the MikroTik RouterOS API."""
    mt_router = await db.get(MikroTikRouter, router_id)
    if not mt_router:
        raise HTTPException(status_code=404, detail="الراوتر غير موجود")

    adapter = MikroTikAdapter(
        host=mt_router.ip_address,
        username=mt_router.api_username,
        password=mt_router.api_password,
        port=mt_router.api_port,
        use_ssl=mt_router.api_ssl,
    )
    try:
        hotspot = adapter.get_active_hotspot_users() if mt_router.service_mode in ("hotspot", "both") else []
        pppoe = adapter.get_active_pppoe_users() if mt_router.service_mode in ("pppoe", "both") else []
        return {"hotspot": hotspot, "pppoe": pppoe}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/disconnect")
async def disconnect_session(
    payload: DisconnectRequest,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(get_current_user),
):
    res = await db.execute(
        select(MikroTikRouter).where(MikroTikRouter.ip_address == payload.nas_ip)
    )
    mt_router = res.scalar_one_or_none()
    if not mt_router:
        raise HTTPException(status_code=404, detail="الراوتر غير مسجل")

    coa_ok = RadiusService.send_disconnect_packet(
        nas_ip=mt_router.ip_address,
        secret=mt_router.radius_secret,
        username=payload.username,
        acct_session_id=payload.acct_session_id,
        coa_port=mt_router.coa_port,
    )
    if coa_ok:
        return {"ok": True, "method": "radius_coa", "message": "تم فصل المشترك عبر RADIUS CoA"}

    # Fallback to direct RouterOS API
    try:
        adapter = MikroTikAdapter(
            host=mt_router.ip_address,
            username=mt_router.api_username,
            password=mt_router.api_password,
            port=mt_router.api_port,
            use_ssl=mt_router.api_ssl,
        )
        removed = adapter.disconnect_user_via_api(payload.username, payload.service_type)
        return {
            "ok": removed > 0,
            "method": "routeros_api",
            "removed": removed,
            "message": "تم فصل المشترك عبر RouterOS API" if removed else "الجلسة غير نشطة",
        }
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"فشل الفصل عبر CoA و API: {exc}")


@router.post("/coa-speed")
async def change_speed_live(
    payload: CoASpeedRequest,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(get_current_user),
):
    res = await db.execute(
        select(MikroTikRouter).where(MikroTikRouter.ip_address == payload.nas_ip)
    )
    mt_router = res.scalar_one_or_none()
    if not mt_router:
        raise HTTPException(status_code=404, detail="الراوتر غير مسجل")

    ok = RadiusService.send_coa_rate_limit(
        nas_ip=mt_router.ip_address,
        secret=mt_router.radius_secret,
        username=payload.username,
        rate_limit=payload.rate_limit,
        acct_session_id=payload.acct_session_id,
        coa_port=mt_router.coa_port,
    )
    if not ok:
        raise HTTPException(status_code=502, detail="لم يستجب الراوتر لحزمة CoA")
    return {"ok": True, "message": "تم تعديل السرعة لحظياً بنجاح"}


@router.websocket("/ws/traffic/{router_id}")
async def websocket_live_traffic(
    websocket: WebSocket,
    router_id: int,
    interface: str = "ether1",
):
    await websocket.accept()
    try:
        async with AsyncSessionLocal() as db:
            mt_router = await db.get(MikroTikRouter, router_id)
            if not mt_router:
                await websocket.send_json({"error": "الراوتر غير موجود"})
                await websocket.close()
                return
            adapter = MikroTikAdapter(
                host=mt_router.ip_address,
                username=mt_router.api_username,
                password=mt_router.api_password,
                port=mt_router.api_port,
                use_ssl=mt_router.api_ssl,
            )

        while True:
            ts = datetime.now(timezone.utc).strftime("%H:%M:%S")
            try:
                data = await asyncio.to_thread(adapter.fetch_interface_traffic, interface)
                await websocket.send_json({
                    "connected": True,
                    "time": ts,
                    "interface": interface,
                    "rx_mbps": round(data["rx_bps"] / 1_000_000, 2),
                    "tx_mbps": round(data["tx_bps"] / 1_000_000, 2),
                })
            except Exception as exc:
                await websocket.send_json({
                    "connected": False,
                    "time": ts,
                    "interface": interface,
                    "rx_mbps": 0.0,
                    "tx_mbps": 0.0,
                    "error": str(exc),
                })
            await asyncio.sleep(2)
    except WebSocketDisconnect:
        pass
