from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth_utils import get_current_user, require_superadmin
from app.database import get_db
from app.models import AdminUser, Profile, RadGroupCheck, RadGroupReply
from app.schemas import ProfileCreate, ProfileOut
from app.services.radius_service import RadiusService

router = APIRouter(prefix="/api/profiles", tags=["Profiles & Plans"])


@router.get("", response_model=List[ProfileOut])
async def list_profiles(
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(get_current_user),
):
    result = await db.execute(select(Profile).order_by(Profile.id.desc()))
    return result.scalars().all()


@router.post("", response_model=ProfileOut)
async def create_profile(
    payload: ProfileCreate,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(require_superadmin),
):
    exists = await db.execute(select(Profile).where(Profile.name == payload.name))
    if exists.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="اسم الباقة موجود مسبقاً")

    profile = Profile(**payload.model_dump())
    db.add(profile)
    await db.flush()
    await RadiusService.sync_profile_to_radius(db, profile)
    from app.models import ActivityLog
    db.add(ActivityLog(action_type="profile", description=f"إضافة باقة جديدة ({profile.name})"))
    await db.commit()
    await db.refresh(profile)
    return profile


@router.put("/{profile_id}", response_model=ProfileOut)
async def update_profile(
    profile_id: int,
    payload: ProfileCreate,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(require_superadmin),
):
    profile = await db.get(Profile, profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="الباقة غير موجودة")

    for k, v in payload.model_dump().items():
        setattr(profile, k, v)

    await RadiusService.sync_profile_to_radius(db, profile)
    await db.commit()
    await db.refresh(profile)
    return profile


@router.delete("/{profile_id}")
async def delete_profile(
    profile_id: int,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(require_superadmin),
):
    profile = await db.get(Profile, profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="الباقة غير موجودة")

    group_name = f"profile_{profile_id}"
    await db.execute(delete(RadGroupCheck).where(RadGroupCheck.groupname == group_name))
    await db.execute(delete(RadGroupReply).where(RadGroupReply.groupname == group_name))
    await db.delete(profile)
    await db.commit()
    return {"ok": True, "message": "تم حذف الباقة بنجاح"}
