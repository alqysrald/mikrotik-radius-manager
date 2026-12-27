from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth_utils import get_current_user, require_superadmin
from app.database import get_db
from app.models import AdminUser, MikroTikRouter, Nas
from app.schemas import RouterCreate, RouterOut, RouterUpdate
from app.services.mikrotik_adapter import MikroTikAdapter

router = APIRouter(prefix="/api/routers", tags=["MikroTik Routers (NAS)"])


@router.get("", response_model=List[RouterOut])
async def list_routers(
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(get_current_user),
):
    result = await db.execute(select(MikroTikRouter).order_by(MikroTikRouter.id.desc()))
    return result.scalars().all()


@router.post("", response_model=RouterOut)
async def create_router(
    payload: RouterCreate,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(require_superadmin),
):
    existing = await db.execute(
        select(MikroTikRouter).where(MikroTikRouter.ip_address == payload.ip_address)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="عنوان IP للراوتر مسجل مسبقاً")

    mt_router = MikroTikRouter(**payload.model_dump())
    db.add(mt_router)

    # Sync to FreeRADIUS 'nas' table
    nas = Nas(
        nasname=payload.ip_address,
        shortname=payload.name[:30],
        type="mikrotik",
        secret=payload.radius_secret,
        description=f"MikroTik {payload.service_mode}",
    )
    db.add(nas)
    from app.models import ActivityLog
    db.add(ActivityLog(action_type="router", description=f"إضافة راوتر جديد ({payload.name})"))
    await db.commit()
    await db.refresh(mt_router)
    return mt_router


@router.patch("/{router_id}", response_model=RouterOut)
async def update_router(
    router_id: int,
    payload: RouterUpdate,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(require_superadmin),
):
    mt_router = await db.get(MikroTikRouter, router_id)
    if not mt_router:
        raise HTTPException(status_code=404, detail="الراوتر غير موجود")

    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(mt_router, k, v)

    # Update NAS secret/shortname
    nas_res = await db.execute(select(Nas).where(Nas.nasname == mt_router.ip_address))
    nas = nas_res.scalar_one_or_none()
    if nas:
        nas.secret = mt_router.radius_secret
        nas.shortname = mt_router.name[:30]

    await db.commit()
    await db.refresh(mt_router)
    return mt_router


@router.delete("/{router_id}")
async def delete_router(
    router_id: int,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(require_superadmin),
):
    mt_router = await db.get(MikroTikRouter, router_id)
    if not mt_router:
        raise HTTPException(status_code=404, detail="الراوتر غير موجود")

    await db.execute(delete(Nas).where(Nas.nasname == mt_router.ip_address))
    await db.delete(mt_router)
    await db.commit()
    return {"ok": True, "message": "تم حذف الراوتر بنجاح"}


@router.post("/{router_id}/test")
async def test_router_connection(
    router_id: int,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(get_current_user),
):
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
        info = adapter.test_connection()
        mt_router.routeros_version = info.get("version")
        mt_router.board_name = info.get("board_name")
        mt_router.architecture = info.get("architecture")
        mt_router.uptime = info.get("uptime")
        mt_router.last_seen = datetime.now(timezone.utc)
        await db.commit()
        return info
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@router.get("/{router_id}/setup-script")
async def get_router_setup_script(
    router_id: int,
    radius_server_ip: str = Query(..., description="عنوان IP لسيرفر الراديوس"),
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(get_current_user),
):
    mt_router = await db.get(MikroTikRouter, router_id)
    if not mt_router:
        raise HTTPException(status_code=404, detail="الراوتر غير موجود")

    return MikroTikAdapter.generate_setup_script(
        radius_server_ip=radius_server_ip,
        radius_secret=mt_router.radius_secret,
        coa_port=mt_router.coa_port,
        service_mode=mt_router.service_mode,
    )


@router.post("/{router_id}/import-userman")
async def import_from_user_manager(
    router_id: int,
    profile_id: int = Query(..., description="رقم الباقة المستهدفة للمشتركين المستوردين"),
    service_type: str = Query("hotspot"),
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(require_superadmin),
):
    from app.models import Profile, Voucher
    from app.services.radius_service import RadiusService

    mt_router = await db.get(MikroTikRouter, router_id)
    if not mt_router:
        raise HTTPException(status_code=404, detail="الراوتر غير موجود")
    profile = await db.get(Profile, profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="الباقة غير موجودة")

    adapter = MikroTikAdapter(
        host=mt_router.ip_address,
        username=mt_router.api_username,
        password=mt_router.api_password,
        port=mt_router.api_port,
        use_ssl=mt_router.api_ssl,
    )
    try:
        um_users = adapter.fetch_user_manager_users()
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))

    imported = 0
    skipped = 0
    for u in um_users:
        exists = await db.execute(select(Voucher).where(Voucher.username == u["username"]))
        if exists.scalar_one_or_none():
            skipped += 1
            continue
        v = Voucher(
            username=u["username"],
            password=u["password"],
            profile_id=profile.id,
            service_type=service_type,
            status="disabled" if u["disabled"] else "unused",
            mac_address=u["mac_address"],
            bind_mac=bool(u["mac_address"]),
            notes=f"مستورد من User Manager ({mt_router.name})",
        )
        db.add(v)
        await db.flush()
        await RadiusService.sync_voucher_to_radius(db, v)
        imported += 1

    await db.commit()
    return {
        "ok": True,
        "imported": imported,
        "skipped": skipped,
        "total_found": len(um_users),
        "message": f"تم استيراد {imported} مستخدم وتخطي {skipped} مكرر",
    }
