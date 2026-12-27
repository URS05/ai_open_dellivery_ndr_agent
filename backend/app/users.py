from typing import Annotated, Literal

from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import User, get_db
from app.security import hash_password, password_matches, read_token
from app.tms import RateLimiter

Role = Literal["operator", "supervisor", "admin"]
RANK = {"operator": 0, "supervisor": 1, "admin": 2}
LOGINS_PER_MINUTE = 5
UNKNOWN_HASH = hash_password("no-such-user")

limiter = RateLimiter()


def throttle(key: str, limit: int) -> None:
    if not limiter.allow(key, limit):
        raise HTTPException(429, "Too many requests. Wait a minute.", {"Retry-After": "60"})


def create(db: Session, email: str, name: str, password: str, role: Role) -> User:
    user = User(
        email=email.lower(),
        name=name,
        role=role,
        password_hash=hash_password(password),
        active=True,
    )
    db.merge(user)
    db.commit()
    return user


def ensure_admin(db: Session) -> None:
    settings = get_settings()
    email, password = settings.admin_email.lower(), settings.admin_password
    if email and password and not db.get(User, email):
        create(db, email, "Admin", password.get_secret_value(), "admin")


def authenticate(db: Session, email: str, password: str) -> User:
    throttle(f"login:{email.lower()}", LOGINS_PER_MINUTE)
    user = db.get(User, email.lower())
    valid = password_matches(password, user.password_hash if user else UNKNOWN_HASH)
    if not (user and user.active and valid):
        raise HTTPException(401, "Email or password is wrong")
    return user


def current_user(
    db: Annotated[Session, Depends(get_db)], authorization: Annotated[str, Header()] = ""
) -> User:
    session = read_token(authorization.removeprefix("Bearer "), get_settings().session_hours * 3600)
    user = db.get(User, session.get("u", "")) if session else None
    if not user or not user.active:
        raise HTTPException(401, "Sign in to use the desk")
    return user


Me = Annotated[User, Depends(current_user)]


def at_least(role: Role):
    def check(user: Me) -> User:
        if RANK[user.role] < RANK[role]:
            raise HTTPException(403, f"This needs the {role} role")
        return user

    return Depends(check)
