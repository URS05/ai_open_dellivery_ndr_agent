import base64
import hashlib
import hmac
import json

from cryptography.fernet import Fernet
from sqlalchemy import Text
from sqlalchemy.types import TypeDecorator

from app.config import get_settings


def digest(value: str) -> str:
    secret = get_settings().app_secret.get_secret_value()
    return hmac.new(secret.encode(), value.encode(), hashlib.sha256).hexdigest()


def cipher() -> Fernet:
    secret = get_settings().app_secret.get_secret_value()
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(secret.encode()).digest()))


class Encrypted(TypeDecorator):
    impl = Text
    cache_ok = True

    def process_bind_param(self, value, dialect):
        return None if value is None else cipher().encrypt(json.dumps(value).encode()).decode()

    def process_result_value(self, value, dialect):
        return None if value is None else json.loads(cipher().decrypt(value.encode()))
