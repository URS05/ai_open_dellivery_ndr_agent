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
    admin_email: str = ""
    admin_password: SecretStr | None = None
    session_hours: int = 12
    chat_link_days: int = 7
    chat_messages_per_minute: int = 20
    retention_days: int = 90
    web_dir: str = "web"
    tms_api_key: SecretStr | None = None
    gemini_api_key: SecretStr | None = None
    gemini_models: str = "gemini-3.1-flash-lite,gemini-3.5-flash-lite"
    nvidia_api_key: SecretStr | None = None
    nvidia_model: str = "qwen/qwen4-35b-a3b"
    cloudflare_api_token: SecretStr | None = None
    cloudflare_account_id: str = ""
    cloudflare_model: str = "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
    reminder_minutes: int = 60
    handoff_minutes: int = 120
    poll_seconds: int = 120
    model_read_cost_inr: float = 0.0
    brand_policy_file: str = ""
    message_cost_inr: float = 0.0
    webhook_secret: SecretStr | None = None
    ab_openings: bool = False
    public_url: str = ""
    twilio_account_sid: str = ""
    twilio_auth_token: SecretStr | None = None
    twilio_from: str = ""
    voice_enabled: bool = False


@lru_cache
def get_settings() -> Settings:
    return Settings()
