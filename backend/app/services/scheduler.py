import logging
from datetime import datetime, timedelta, timezone
from sqlalchemy import func, select
from app.database import AsyncSessionLocal
from app.models import MikroTikRouter, Profile, RadAcct, Voucher
from app.services.mikrotik_adapter import MikroTikAdapter
from app.services.radius_service import RadiusService

logger = logging.getLogger(__name__)


async def sync_accounting_and_enforce_limits():
    """
    Periodic background job:
    1. Detect first login on unused vouchers -> set first_used_at, expires_at, and bind MAC if enabled.
    2. Update total data_used_bytes & time_used_seconds from radacct.
    3. Expire & disconnect vouchers that exceeded validity_days, session_timeout, or data_limit_mb.
    """
    async with AsyncSessionLocal() as db:
        try:
            now = datetime.now(timezone.utc)
            result = await db.execute(
                select(Voucher, Profile)
                .join(Profile, Voucher.profile_id == Profile.id)
                .where(Voucher.status.in_(["unused", "active"]))
            )
            rows = result.all()

            for voucher, profile in rows:
                # Aggregate usage from radacct
                acct_q = await db.execute(
                    select(
                        func.min(RadAcct.acctstarttime),
                        func.coalesce(func.sum(RadAcct.acctsessiontime), 0),
                        func.coalesce(
                            func.sum(RadAcct.acctinputoctets + RadAcct.acctoutputoctets), 0
                        ),
                    ).where(RadAcct.username == voucher.username)
                )
                first_start, total_time, total_bytes = acct_q.one()

                if first_start is not None:
                    if voucher.status == "unused":
                        voucher.status = "active"
                        voucher.first_used_at = first_start
                        if profile.validity_days:
                            voucher.expires_at = first_start + timedelta(days=profile.validity_days)

                        # Bind MAC address from first session if enabled
                        if voucher.bind_mac and not voucher.mac_address:
                            mac_q = await db.execute(
                                select(RadAcct.callingstationid)
                                .where(
                                    RadAcct.username == voucher.username,
                                    RadAcct.callingstationid.is_not(None),
                                )
                                .order_by(RadAcct.acctstarttime.asc())
                                .limit(1)
                            )
                            mac = mac_q.scalar_one_or_none()
                            if mac:
                                voucher.mac_address = mac

                        await RadiusService.sync_voucher_to_radius(db, voucher)

                    voucher.time_used_seconds = int(total_time or 0)
                    voucher.data_used_bytes = int(total_bytes or 0)

                # Check expiration / quota exhaustion
                should_expire = False
                if voucher.expires_at and now >= voucher.expires_at:
                    should_expire = True
                if profile.session_timeout and voucher.time_used_seconds >= profile.session_timeout:
                    should_expire = True
                if profile.data_limit_mb and voucher.data_used_bytes >= (profile.data_limit_mb * 1024 * 1024):
                    should_expire = True

                if should_expire and voucher.status != "expired":
                    voucher.status = "expired"
                    await RadiusService.sync_voucher_to_radius(db, voucher)
                    if voucher.service_type == "pppoe":
                        from app.services.telegram_service import send_telegram_message
                        await send_telegram_message(
                            db,
                            f"⚠️ <b>انتهاء اشتراك PPPoE</b>\nالمستخدم: <code>{voucher.username}</code>\nالعميل: {voucher.customer_name or '-'}",
                        )

                    # Disconnect any active sessions for this user
                    active_q = await db.execute(
                        select(RadAcct).where(
                            RadAcct.username == voucher.username,
                            RadAcct.acctstoptime.is_(None),
                        )
                    )
                    for sess in active_q.scalars().all():
                        router_q = await db.execute(
                            select(MikroTikRouter).where(
                                MikroTikRouter.ip_address == sess.nasipaddress
                            )
                        )
                        router = router_q.scalar_one_or_none()
                        if router:
                            ok = RadiusService.send_disconnect_packet(
                                nas_ip=router.ip_address,
                                secret=router.radius_secret,
                                username=voucher.username,
                                acct_session_id=sess.acctsessionid,
                                coa_port=router.coa_port,
                            )
                            if not ok:
                                try:
                                    adapter = MikroTikAdapter(
                                        host=router.ip_address,
                                        username=router.api_username,
                                        password=router.api_password,
                                        port=router.api_port,
                                        use_ssl=router.api_ssl,
                                    )
                                    adapter.disconnect_user_via_api(
                                        voucher.username, voucher.service_type
                                    )
                                except Exception:
                                    pass

            await db.commit()
        except Exception as exc:
            logger.error("Scheduler error: %s", exc)
            await db.rollback()
