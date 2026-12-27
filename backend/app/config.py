from functools import lru_cache

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=("../.env", ".env"), extra="ignore")

    app_secret: SecretStr = Field(min_length=32)
    database_url: str = "sqlite:///ndr.db"
    tms_base_url: str = "https://d2fx6o52qv8n2b.cloudfront.net"
    tms_requests_per_minute: int = 28
    enable_eval_api: bool = False
    ops_token: SecretStr | None = None
    web_dir: str = "web"
    tms_api_key: SecretStr | None = None
    gemini_api_key: SecretStr | None = None
    gemini_model: str = "gemini-3.5-flash-lite"
    reminder_minutes: int = 60
    handoff_minutes: int = 120
    poll_seconds: int = 120


@lru_cache
def get_settings() -> Settings:
    return Settings()
