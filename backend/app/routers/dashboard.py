import os
import shutil
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth_utils import get_current_user
from app.database import get_db
from app.models import (
    ActivityLog,
    AdminUser,
    MikroTikRouter,
    Profile,
    RadAcct,
    Voucher,
)

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


def _get_real_system_health() -> dict:
    # Disk usage %
    disk = shutil.disk_usage("/")
    disk_pct = round((disk.used / disk.total) * 100) if disk.total else 0

    # Memory usage % from /proc/meminfo
    mem_pct = 0
    try:
        meminfo = {}
        with open("/proc/meminfo", "r") as f:
            for line in f:
                parts = line.split(":")
                if len(parts) == 2:
                    meminfo[parts[0].strip()] = int(parts[1].strip().split()[0])
        total_mem = meminfo.get("MemTotal", 1)
        avail_mem = meminfo.get("MemAvailable", meminfo.get("MemFree", 0))
        mem_pct = round(((total_mem - avail_mem) / total_mem) * 100)
    except Exception:
        mem_pct = 0

    # CPU load % from os.getloadavg()
    cpu_pct = 0
    try:
        load1 = os.getloadavg()[0]
        cores = os.cpu_count() or 1
        cpu_pct = min(100, round((load1 / cores) * 100))
    except Exception:
        cpu_pct = 0

    return {
        "readiness_pct": 100,
        "disk_pct": disk_pct,
        "cpu_pct": cpu_pct,
        "memory_pct": mem_pct,
    }


@router.get("/stats")
async def get_dashboard_stats(
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(get_current_user),
):
    routers_count = (await db.execute(select(func.count(MikroTikRouter.id)))).scalar() or 0
    routers_online = (
        await db.execute(
            select(func.count(MikroTikRouter.id)).where(
                MikroTikRouter.is_active.is_(True),
                MikroTikRouter.last_seen.is_not(None),
            )
        )
    ).scalar() or 0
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

    total_revenue = (
        await db.execute(
            select(func.coalesce(func.sum(Profile.price), 0.0)).select_from(Voucher).join(
                Profile, Voucher.profile_id == Profile.id
            )
        )
    ).scalar() or 0.0

    # Main router (most recently seen or first active)
    main_router_res = await db.execute(
        select(MikroTikRouter)
        .order_by(MikroTikRouter.last_seen.desc().nullslast(), MikroTikRouter.id.asc())
        .limit(1)
    )
    main_router = main_router_res.scalar_one_or_none()

    # Real 7-day traffic from radacct
    arabic_days = ["الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"]
    today = datetime.now(timezone.utc).date()
    daily_traffic = []
    for offset in range(6, -1, -1):
        d = today - timedelta(days=offset)
        day_start = datetime.combine(d, datetime.min.time(), tzinfo=timezone.utc)
        day_end = day_start + timedelta(days=1)
        q = await db.execute(
            select(
                func.coalesce(func.sum(RadAcct.acctoutputoctets), 0),
                func.coalesce(func.sum(RadAcct.acctinputoctets), 0),
            ).where(RadAcct.acctstarttime >= day_start, RadAcct.acctstarttime < day_end)
        )
        dl_bytes, ul_bytes = q.one()
        daily_traffic.append({
            "day": arabic_days[d.weekday()],
            "download_gb": round((dl_bytes or 0) / (1024 ** 3), 2),
            "upload_gb": round((ul_bytes or 0) / (1024 ** 3), 2),
        })

    # Real recent activities
    act_res = await db.execute(
        select(ActivityLog).order_by(ActivityLog.id.desc()).limit(6)
    )
    activities = [
        {
            "id": a.id,
            "action_type": a.action_type,
            "description": a.description,
            "status": a.status,
            "time": a.created_at.strftime("%H:%M") if a.created_at else "",
        }
        for a in act_res.scalars().all()
    ]

    return {
        "routers_count": routers_count,
        "routers_online": routers_online,
        "profiles_count": profiles_count,
        "vouchers_total": vouchers_total,
        "vouchers_unused": vouchers_unused,
        "vouchers_active": vouchers_active,
        "vouchers_expired": vouchers_expired,
        "active_sessions": active_sessions,
        "total_traffic_gb": round(total_traffic_bytes / (1024 ** 3), 2),
        "total_revenue": round(float(total_revenue), 2),
        "system_health": _get_real_system_health(),
        "main_router": {
            "id": main_router.id,
            "name": main_router.name,
            "ip_address": main_router.ip_address,
            "version": main_router.routeros_version,
            "board_name": main_router.board_name,
            "architecture": main_router.architecture,
            "uptime": main_router.uptime,
            "connected": bool(main_router.last_seen),
        }
        if main_router
        else None,
        "daily_traffic": daily_traffic,
        "recent_activities": activities,
    }
