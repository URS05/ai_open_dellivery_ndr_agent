import base64
import hashlib
import hmac
import json
import os
import time

from cryptography.fernet import Fernet, InvalidToken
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


def issue(payload: dict) -> str:
    return cipher().encrypt_at_time(json.dumps(payload).encode(), int(time.time())).decode()


def read_token(token: str, ttl: int) -> dict | None:
    try:
        return json.loads(cipher().decrypt_at_time(token.encode(), ttl, int(time.time())))
    except (InvalidToken, ValueError):
        return None


def hash_password(password: str, salt: bytes | None = None) -> str:
    salt = salt or os.urandom(16)
    derived = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return f"{salt.hex()}:{derived.hex()}"


def password_matches(password: str, stored: str) -> bool:
    salt = bytes.fromhex(stored.split(":")[0])
    return hmac.compare_digest(hash_password(password, salt), stored)
