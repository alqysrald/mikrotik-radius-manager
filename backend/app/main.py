from contextlib import asynccontextmanager
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select

from app.auth_utils import hash_password
from app.config import settings
from app.database import AsyncSessionLocal, init_db
from app.models import AdminUser
from app.routers import auth, dashboard, profiles, resellers, routers, sessions, settings as settings_router, vouchers
from app.services.scheduler import sync_accounting_and_enforce_limits

scheduler = AsyncIOScheduler()


async def seed_default_admin():
    async with AsyncSessionLocal() as db:
        res = await db.execute(
            select(AdminUser).where(AdminUser.username == settings.DEFAULT_ADMIN_USER)
        )
        if not res.scalar_one_or_none():
            admin = AdminUser(
                username=settings.DEFAULT_ADMIN_USER,
                full_name="المدير العام",
                hashed_password=hash_password(settings.DEFAULT_ADMIN_PASS),
                role="superadmin",
                balance=0.0,
            )
            db.add(admin)
            await db.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    await seed_default_admin()
    scheduler.add_job(
        sync_accounting_and_enforce_limits,
        "interval",
        seconds=60,
        id="radius_sync_job",
        replace_existing=True,
    )
    scheduler.start()
    yield
    scheduler.shutdown(wait=False)


app = FastAPI(
    title="MikroTik RADIUS Manager API",
    description="نظام إدارة راديوس مركزي للتحكم بالهوتسبوت و PPPoE والكروت على جميع إصدارات المايكروتيك",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(dashboard.router)
app.include_router(routers.router)
app.include_router(profiles.router)
app.include_router(vouchers.router)
app.include_router(sessions.router)
app.include_router(resellers.router)
app.include_router(settings_router.router)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "mikrotik-radius-manager"}
