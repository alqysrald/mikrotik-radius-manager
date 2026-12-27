from typing import List
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth_utils import (
    create_access_token,
    get_current_user,
    hash_password,
    require_superadmin,
    verify_password,
)
from app.database import get_db
from app.models import AdminUser
from app.schemas import AdminUserCreate, AdminUserOut, Token

router = APIRouter(prefix="/api/auth", tags=["Auth & Resellers"])


@router.post("/login", response_model=Token)
async def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(AdminUser).where(AdminUser.username == form_data.username))
    user = result.scalar_one_or_none()
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="اسم المستخدم أو كلمة المرور غير صحيحة")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="الحساب معطل")

    token = create_access_token({"sub": user.username, "role": user.role})
    return Token(
        access_token=token,
        username=user.username,
        role=user.role,
        full_name=user.full_name,
    )


@router.get("/me", response_model=AdminUserOut)
async def get_me(current_user: AdminUser = Depends(get_current_user)):
    return current_user


@router.get("/users", response_model=List[AdminUserOut])
async def list_users(
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(require_superadmin),
):
    result = await db.execute(select(AdminUser).order_by(AdminUser.id.desc()))
    return result.scalars().all()


@router.post("/users", response_model=AdminUserOut)
async def create_user(
    payload: AdminUserCreate,
    db: AsyncSession = Depends(get_db),
    _: AdminUser = Depends(require_superadmin),
):
    exists = await db.execute(select(AdminUser).where(AdminUser.username == payload.username))
    if exists.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="اسم المستخدم موجود مسبقاً")

    user = AdminUser(
        username=payload.username,
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        role=payload.role,
        balance=payload.balance,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user
