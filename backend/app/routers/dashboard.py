from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth_utils import get_current_user
from app.database import get_db
from app.models import AdminUser, MikroTikRouter, Profile, RadAcct, Voucher

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/stats")
async def get_dashboard_stats(
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(get_current_user),
):
    routers_count = (await db.execute(select(func.count(MikroTikRouter.id)))).scalar() or 0
    profiles_count = (await db.execute(select(func.count(Profile.id)))).scalar() or 0
    vouchers_total = (await db.execute(select(func.count(Voucher.id)))).scalar() or 0
    vouchers_unused = (
        await db.execute(select(func.count(Voucher.id)).where(Voucher.status == "unused"))
    ).scalar() or 0
    vouchers_active = (
        await db.execute(select(func.count(Voucher.id)).where(Voucher.status == "active"))
    ).scalar() or 0
    vouchers_expired = (
        await db.execute(select(func.count(Voucher.id)).where(Voucher.status == "expired"))
    ).scalar() or 0
    active_sessions = (
        await db.execute(select(func.count(RadAcct.radacctid)).where(RadAcct.acctstoptime.is_(None)))
    ).scalar() or 0
    total_traffic_bytes = (
        await db.execute(
            select(
                func.coalesce(func.sum(RadAcct.acctinputoctets + RadAcct.acctoutputoctets), 0)
            )
        )
    ).scalar() or 0

    return {
        "routers_count": routers_count,
        "profiles_count": profiles_count,
        "vouchers_total": vouchers_total,
        "vouchers_unused": vouchers_unused,
        "vouchers_active": vouchers_active,
        "vouchers_expired": vouchers_expired,
        "active_sessions": active_sessions,
        "total_traffic_gb": round(total_traffic_bytes / (1024 ** 3), 2),
    }
