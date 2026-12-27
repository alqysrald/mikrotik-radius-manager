import logging
from typing import Dict
import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import SystemSetting

logger = logging.getLogger(__name__)


async def get_all_settings(db: AsyncSession) -> Dict[str, str]:
    res = await db.execute(select(SystemSetting))
    return {row.key: row.value for row in res.scalars().all()}


async def set_setting(db: AsyncSession, key: str, value: str) -> None:
    existing = await db.get(SystemSetting, key)
    if existing:
        existing.value = value
    else:
        db.add(SystemSetting(key=key, value=value))


async def send_telegram_message(db: AsyncSession, text: str) -> bool:
    cfg = await get_all_settings(db)
    token = cfg.get("telegram_bot_token", "").strip()
    chat_id = cfg.get("telegram_chat_id", "").strip()
    if not token or not chat_id:
        return False

    url = f"https://api.telegram.org/bot{token}/sendMessage"
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(
                url,
                json={"chat_id": chat_id, "text": text, "parse_mode": "HTML"},
            )
            return resp.status_code == 200
    except Exception as exc:
        logger.warning("Telegram send failed: %s", exc)
        return False
