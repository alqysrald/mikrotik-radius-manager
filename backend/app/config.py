from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    DATABASE_URL: str = "sqlite+aiosqlite:///./radius_manager.db"
    REDIS_URL: str = "redis://localhost:6379/0"

    SECRET_KEY: str = "mikrotik_radius_super_secret_key_2026_dev"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    DEFAULT_ADMIN_USER: str = "admin"
    DEFAULT_ADMIN_PASS: str = "admin123"

    RADIUS_SECRET: str = "testing123"
    RADIUS_COA_PORT: int = 3799


settings = Settings()
