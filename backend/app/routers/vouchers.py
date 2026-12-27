import csv
import io
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth_utils import get_current_user
from app.database import get_db
from app.models import AdminUser, Voucher, VoucherBatch
from app.schemas import BatchGenerateRequest, BatchOut, SingleUserCreate, VoucherOut
from app.services.radius_service import RadiusService
from app.services.voucher_service import VoucherService

router = APIRouter(prefix="/api/vouchers", tags=["Vouchers & Users"])


@router.get("/batches", response_model=List[BatchOut])
async def list_batches(
    db: AsyncSession = Depends(get_db),
    current_user: AdminUser = Depends(get_current_user),
):
    q = select(VoucherBatch).order_by(VoucherBatch.id.desc())
    if current_user.role != "superadmin":
        q = q.where(VoucherBatch.reseller_id == current_user.id)
    res = await db.execute(q)
    return res.scalars().all()


@router.post("/batches/generate", response_model=List[VoucherOut])
async def generate_voucher_batch(
    payload: BatchGenerateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: AdminUser = Depends(get_current_user),
):
    try:
        _, vouchers = await VoucherService.generate_batch(
            db, payload, reseller_id=current_user.id
        )
        return vouchers
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("", response_model=List[VoucherOut])
async def list_vouchers(
    batch_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    service_type: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(200, le=5000),
    db: AsyncSession = Depends(get_db),
    current_user: AdminUser = Depends(get_current_user),
):
    q = select(Voucher).order_by(Voucher.id.desc()).limit(limit)
    if current_user.role != "superadmin":
        q = q.where(Voucher.reseller_id == current_user.id)
    if batch_id:
        q = q.where(Voucher.batch_id == batch_id)
    if status:
        q = q.where(Voucher.status == status)
    if service_type:
        q = q.where(Voucher.service_type == service_type)
    if search:
        q = q.where(Voucher.username.ilike(f"%{search}%"))

    res = await db.execute(q)
    return res.scalars().all()


@router.post("/single", response_model=VoucherOut)
async def create_single_user(
    payload: SingleUserCreate,
    db: AsyncSession = Depends(get_db),
    current_user: AdminUser = Depends(get_current_user),
):
    try:
        return await VoucherService.create_single_user(
            db, payload, reseller_id=current_user.id
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/{voucher_id}/toggle", response_model=VoucherOut)
async def toggle_voucher_status(
    voucher_id: int,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(get_current_user),
):
    voucher = await db.get(Voucher, voucher_id)
    if not voucher:
        raise HTTPException(status_code=404, detail="الكرت أو المشترك غير موجود")

    voucher.status = "disabled" if voucher.status != "disabled" else (
        "active" if voucher.first_used_at else "unused"
    )
    await RadiusService.sync_voucher_to_radius(db, voucher)
    await db.commit()
    await db.refresh(voucher)
    return voucher


@router.post("/{voucher_id}/unbind-mac", response_model=VoucherOut)
async def unbind_mac(
    voucher_id: int,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(get_current_user),
):
    voucher = await db.get(Voucher, voucher_id)
    if not voucher:
        raise HTTPException(status_code=404, detail="الكرت غير موجود")

    voucher.mac_address = None
    await RadiusService.sync_voucher_to_radius(db, voucher)
    await db.commit()
    await db.refresh(voucher)
    return voucher


@router.delete("/{voucher_id}")
async def delete_voucher(
    voucher_id: int,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(get_current_user),
):
    voucher = await db.get(Voucher, voucher_id)
    if not voucher:
        raise HTTPException(status_code=404, detail="الكرت غير موجود")

    await RadiusService.remove_voucher_from_radius(db, voucher.username)
    await db.delete(voucher)
    await db.commit()
    return {"ok": True}


@router.get("/batches/{batch_id}/export-csv")
async def export_batch_csv(
    batch_id: int,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(get_current_user),
):
    res = await db.execute(select(Voucher).where(Voucher.batch_id == batch_id))
    vouchers = res.scalars().all()
    if not vouchers:
        raise HTTPException(status_code=404, detail="لا توجد كروت في هذه الدفعة")

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Username", "Password", "Service", "Status", "Created At"])
    for v in vouchers:
        writer.writerow([v.username, v.password, v.service_type, v.status, v.created_at.isoformat()])

    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=batch_{batch_id}.csv"},
    )


@router.get("/batches/{batch_id}/export-pdf")
async def export_batch_pdf(
    batch_id: int,
    layout: str = Query("a4", pattern="^(a4|thermal)$"),
    network_name: str = Query("WiFi Network"),
    hotspot_login_url: str = Query("http://hotspot.local/login"),
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(get_current_user),
):
    from app.models import Profile
    from app.services.pdf_service import generate_vouchers_pdf

    batch = await db.get(VoucherBatch, batch_id)
    if not batch:
        raise HTTPException(status_code=404, detail="الدفعة غير موجودة")
    profile = await db.get(Profile, batch.profile_id)
    res = await db.execute(select(Voucher).where(Voucher.batch_id == batch_id))
    vouchers = res.scalars().all()
    if not vouchers:
        raise HTTPException(status_code=404, detail="لا توجد كروت في هذه الدفعة")

    pdf_bytes = generate_vouchers_pdf(
        vouchers=vouchers,
        profile=profile,
        network_name=network_name,
        hotspot_login_url=hotspot_login_url,
        layout=layout,
    )
    return StreamingResponse(
        iter([pdf_bytes]),
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=vouchers_batch_{batch_id}_{layout}.pdf"},
    )
