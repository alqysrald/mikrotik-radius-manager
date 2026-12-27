import secrets
import string
from typing import List, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AdminUser, Profile, RadCheck, RadUserGroup, ResellerTransaction, Voucher, VoucherBatch
from app.schemas import BatchGenerateRequest, SingleUserCreate
from app.services.radius_service import RadiusService


def _generate_code(length: int, code_type: str, prefix: str = "") -> str:
    alphabet = string.digits if code_type == "digits" else (string.ascii_uppercase + string.digits)
    # Exclude ambiguous characters for alphanumeric
    if code_type != "digits":
        alphabet = alphabet.replace("O", "").replace("0", "").replace("I", "").replace("1", "")
    body_len = max(1, length - len(prefix))
    body = "".join(secrets.choice(alphabet) for _ in range(body_len))
    return f"{prefix}{body}"


class VoucherService:
    @staticmethod
    async def _charge_reseller(
        db: AsyncSession, reseller_id: Optional[int], total_price: float, description: str
    ) -> None:
        if not reseller_id or total_price <= 0:
            return
        user = await db.get(AdminUser, reseller_id)
        if not user or user.role == "superadmin":
            return
        discount = total_price * (max(0.0, min(user.commission_rate, 100.0)) / 100.0)
        net_cost = round(total_price - discount, 2)
        if user.balance < net_cost:
            raise ValueError(
                f"رصيد الوكيل غير كافٍ. المطلوب: {net_cost}، المتوفر: {user.balance}"
            )
        user.balance = round(user.balance - net_cost, 2)
        db.add(
            ResellerTransaction(
                reseller_id=user.id,
                tx_type="debit",
                amount=net_cost,
                balance_after=user.balance,
                description=f"{description} (عمولة: {round(discount, 2)})",
            )
        )

    @staticmethod
    async def generate_batch(
        db: AsyncSession,
        req: BatchGenerateRequest,
        reseller_id: Optional[int] = None,
    ) -> tuple[VoucherBatch, List[Voucher]]:
        profile = await db.get(Profile, req.profile_id)
        if not profile:
            raise ValueError("الباقة غير موجودة")

        await VoucherService._charge_reseller(
            db,
            reseller_id,
            profile.price * req.quantity,
            f"توليد {req.quantity} كرت ({profile.name})",
        )

        batch = VoucherBatch(
            name=req.batch_name,
            profile_id=req.profile_id,
            reseller_id=reseller_id,
            quantity=req.quantity,
            prefix=req.prefix,
            code_length=req.code_length,
            code_type=req.code_type,
            service_type=req.service_type,
        )
        db.add(batch)
        await db.flush()

        # Fetch existing usernames to avoid collisions
        existing_res = await db.execute(select(Voucher.username))
        existing_usernames = set(existing_res.scalars().all())

        vouchers: List[Voucher] = []
        radchecks: List[RadCheck] = []
        radusergroups: List[RadUserGroup] = []
        group_name = f"profile_{profile.id}"

        attempts = 0
        max_attempts = req.quantity * 10
        while len(vouchers) < req.quantity and attempts < max_attempts:
            attempts += 1
            username = _generate_code(req.code_length, req.code_type, req.prefix)
            if username in existing_usernames:
                continue
            existing_usernames.add(username)
            password = username if req.same_password else _generate_code(6, req.code_type)

            v = Voucher(
                username=username,
                password=password,
                batch_id=batch.id,
                profile_id=profile.id,
                reseller_id=reseller_id,
                service_type=req.service_type,
                status="unused",
                bind_mac=req.bind_mac,
            )
            vouchers.append(v)
            radchecks.append(
                RadCheck(
                    username=username,
                    attribute="Cleartext-Password",
                    op=":=",
                    value=password,
                )
            )
            radusergroups.append(
                RadUserGroup(
                    username=username,
                    groupname=group_name,
                    priority=1,
                )
            )

        db.add_all(vouchers)
        db.add_all(radchecks)
        db.add_all(radusergroups)
        from app.models import ActivityLog
        db.add(
            ActivityLog(
                action_type="voucher",
                description=f"توليد {len(vouchers)} كرت ({profile.name})",
            )
        )
        await db.commit()
        await db.refresh(batch)
        return batch, vouchers

    @staticmethod
    async def create_single_user(
        db: AsyncSession,
        req: SingleUserCreate,
        reseller_id: Optional[int] = None,
    ) -> Voucher:
        existing = await db.execute(select(Voucher).where(Voucher.username == req.username))
        if existing.scalar_one_or_none():
            raise ValueError("اسم المستخدم موجود مسبقاً")

        profile = await db.get(Profile, req.profile_id)
        if not profile:
            raise ValueError("الباقة غير موجودة")

        voucher = Voucher(
            username=req.username,
            password=req.password,
            profile_id=req.profile_id,
            reseller_id=reseller_id,
            service_type=req.service_type,
            status="unused",
            bind_mac=req.bind_mac,
            mac_address=req.mac_address,
            customer_name=req.customer_name,
            customer_phone=req.customer_phone,
            notes=req.notes,
        )
        db.add(voucher)
        await db.flush()
        await RadiusService.sync_voucher_to_radius(db, voucher)
        from app.models import ActivityLog
        db.add(
            ActivityLog(
                action_type="voucher",
                description=f"إضافة مستخدم جديد ({req.username})",
            )
        )
        await db.commit()
        await db.refresh(voucher)
        return voucher
