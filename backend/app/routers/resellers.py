from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth_utils import get_current_user, hash_password, require_superadmin
from app.database import get_db
from app.models import AdminUser, Profile, ResellerTransaction, Voucher
from app.schemas import (
    AdminUserCreate,
    AdminUserOut,
    ResellerTopupRequest,
    ResellerTransactionOut,
)

router = APIRouter(prefix="/api/resellers", tags=["Resellers & POS"])


@router.get("", response_model=List[AdminUserOut])
async def list_resellers(
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(require_superadmin),
):
    res = await db.execute(
        select(AdminUser).where(AdminUser.role == "reseller").order_by(AdminUser.id.desc())
    )
    return res.scalars().all()


@router.post("", response_model=AdminUserOut)
async def create_reseller(
    payload: AdminUserCreate,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(require_superadmin),
):
    exists = await db.execute(select(AdminUser).where(AdminUser.username == payload.username))
    if exists.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="اسم المستخدم موجود مسبقاً")

    reseller = AdminUser(
        username=payload.username,
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        role="reseller",
        balance=payload.balance,
        commission_rate=payload.commission_rate,
    )
    db.add(reseller)
    await db.flush()
    if payload.balance > 0:
        db.add(
            ResellerTransaction(
                reseller_id=reseller.id,
                tx_type="deposit",
                amount=payload.balance,
                balance_after=payload.balance,
                description="رصيد افتتاحي",
            )
        )
    await db.commit()
    await db.refresh(reseller)
    return reseller


@router.post("/{reseller_id}/topup", response_model=AdminUserOut)
async def topup_reseller(
    reseller_id: int,
    payload: ResellerTopupRequest,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(require_superadmin),
):
    reseller = await db.get(AdminUser, reseller_id)
    if not reseller or reseller.role != "reseller":
        raise HTTPException(status_code=404, detail="الوكيل غير موجود")

    reseller.balance = round(reseller.balance + payload.amount, 2)
    db.add(
        ResellerTransaction(
            reseller_id=reseller.id,
            tx_type="deposit",
            amount=payload.amount,
            balance_after=reseller.balance,
            description=payload.description,
        )
    )
    await db.commit()
    await db.refresh(reseller)
    return reseller


@router.get("/{reseller_id}/transactions", response_model=List[ResellerTransactionOut])
async def list_reseller_transactions(
    reseller_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: AdminUser = Depends(get_current_user),
):
    if current_user.role != "superadmin" and current_user.id != reseller_id:
        raise HTTPException(status_code=403, detail="غير مصرح")
    res = await db.execute(
        select(ResellerTransaction)
        .where(ResellerTransaction.reseller_id == reseller_id)
        .order_by(ResellerTransaction.id.desc())
        .limit(100)
    )
    return res.scalars().all()


@router.get("/{reseller_id}/report")
async def reseller_profit_report(
    reseller_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: AdminUser = Depends(get_current_user),
):
    if current_user.role != "superadmin" and current_user.id != reseller_id:
        raise HTTPException(status_code=403, detail="غير مصرح")

    reseller = await db.get(AdminUser, reseller_id)
    if not reseller:
        raise HTTPException(status_code=404, detail="الوكيل غير موجود")

    q = await db.execute(
        select(
            func.count(Voucher.id),
            func.coalesce(func.sum(Profile.price), 0.0),
        )
        .join(Profile, Voucher.profile_id == Profile.id)
        .where(Voucher.reseller_id == reseller_id)
    )
    total_cards, gross_sales = q.one()
    gross_sales = float(gross_sales or 0.0)
    profit = round(gross_sales * (reseller.commission_rate / 100.0), 2)
    net_owed = round(gross_sales - profit, 2)

    return {
        "reseller_id": reseller.id,
        "username": reseller.username,
        "full_name": reseller.full_name,
        "balance": reseller.balance,
        "commission_rate": reseller.commission_rate,
        "total_cards_generated": total_cards,
        "gross_sales": gross_sales,
        "estimated_profit": profit,
        "net_cost": net_owed,
    }
