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


@lru_cache
def get_settings() -> Settings:
    return Settings()
