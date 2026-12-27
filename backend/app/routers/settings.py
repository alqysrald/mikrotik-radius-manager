from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth_utils import require_superadmin
from app.database import get_db
from app.models import AdminUser, Profile, RadAcct, Voucher
from app.schemas import TelegramSettingsSchema
from app.services.telegram_service import (
    get_all_settings,
    send_telegram_message,
    set_setting,
)

router = APIRouter(prefix="/api/settings", tags=["Settings & Telegram"])


@router.get("", response_model=TelegramSettingsSchema)
async def read_settings(
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(require_superadmin),
):
    cfg = await get_all_settings(db)
    return TelegramSettingsSchema(
        telegram_bot_token=cfg.get("telegram_bot_token", ""),
        telegram_chat_id=cfg.get("telegram_chat_id", ""),
        notify_router_down=cfg.get("notify_router_down", "true") == "true",
        notify_pppoe_expiring=cfg.get("notify_pppoe_expiring", "true") == "true",
        notify_daily_sales=cfg.get("notify_daily_sales", "true") == "true",
        hotspot_login_url=cfg.get("hotspot_login_url", "http://hotspot.local/login"),
    )


@router.put("", response_model=TelegramSettingsSchema)
async def update_settings(
    payload: TelegramSettingsSchema,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(require_superadmin),
):
    await set_setting(db, "telegram_bot_token", payload.telegram_bot_token)
    await set_setting(db, "telegram_chat_id", payload.telegram_chat_id)
    await set_setting(db, "notify_router_down", "true" if payload.notify_router_down else "false")
    await set_setting(db, "notify_pppoe_expiring", "true" if payload.notify_pppoe_expiring else "false")
    await set_setting(db, "notify_daily_sales", "true" if payload.notify_daily_sales else "false")
    await set_setting(db, "hotspot_login_url", payload.hotspot_login_url)
    await db.commit()
    return payload


@router.post("/telegram/test")
async def test_telegram(
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(require_superadmin),
):
    ok = await send_telegram_message(
        db, "✅ <b>MikroTik RADIUS Manager</b>\nتم ربط بوت التليجرام بنجاح!"
    )
    if not ok:
        raise HTTPException(
            status_code=400,
            detail="فشل الإرسال. تأكد من صحة Bot Token و Chat ID",
        )
    return {"ok": True, "message": "تم إرسال رسالة الاختبار إلى تليجرام"}


@router.post("/telegram/daily-report")
async def send_daily_sales_report(
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(require_superadmin),
):
    today = datetime.now(timezone.utc).date()
    today_start = datetime.combine(today, datetime.min.time(), tzinfo=timezone.utc)

    q = await db.execute(
        select(
            func.count(Voucher.id),
            func.coalesce(func.sum(Profile.price), 0.0),
        )
        .join(Profile, Voucher.profile_id == Profile.id)
        .where(Voucher.created_at >= today_start)
    )
    count_today, sales_today = q.one()
    active_sessions = (
        await db.execute(select(func.count(RadAcct.radacctid)).where(RadAcct.acctstoptime.is_(None)))
    ).scalar() or 0

    msg = (
        f"📊 <b>التقرير اليومي - راديوس مانجر</b>\n"
        f"• الكروت المولدة اليوم: <b>{count_today}</b>\n"
        f"• إجمالي المبيعات اليوم: <b>{round(float(sales_today or 0), 2)}</b>\n"
        f"• المتصلون حالياً: <b>{active_sessions}</b>"
    )
    ok = await send_telegram_message(db, msg)
    return {"ok": ok, "report": msg}


@router.get("/backup")
async def download_backup(
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(require_superadmin),
):
    import json
    from fastapi.responses import Response
    from app.models import ActivityLog, MikroTikRouter

    routers = (await db.execute(select(MikroTikRouter))).scalars().all()
    profiles = (await db.execute(select(Profile))).scalars().all()
    vouchers = (await db.execute(select(Voucher))).scalars().all()

    data = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "routers": [{"name": r.name, "ip_address": r.ip_address, "service_mode": r.service_mode} for r in routers],
        "profiles": [{"name": p.name, "rate_limit": p.rate_limit, "price": p.price} for p in profiles],
        "vouchers": [{"username": v.username, "password": v.password, "status": v.status, "service_type": v.service_type} for v in vouchers],
    }
    db.add(ActivityLog(action_type="backup", description="تصدير نسخة احتياطية للنظام"))
    await db.commit()
    return Response(
        content=json.dumps(data, ensure_ascii=False, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": "attachment; filename=mikrotik_radius_backup.json"},
    )
