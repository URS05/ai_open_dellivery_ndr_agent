from fastapi import APIRouter
from pydantic import BaseModel, Field

from app import users
from app.api import Db
from app.db import User
from app.security import issue

router = APIRouter(prefix="/api/auth")


class Credentials(BaseModel):
    email: str = Field(min_length=3, max_length=120)
    password: str = Field(min_length=1, max_length=200)


class Person(BaseModel):
    email: str
    name: str
    role: str
    active: bool


class Session(BaseModel):
    token: str
    user: Person


def person(user: User) -> Person:
    return Person(email=user.email, name=user.name, role=user.role, active=user.active)


@router.post("/login")
def login(body: Credentials, db: Db) -> Session:
    user = users.authenticate(db, body.email, body.password)
    return Session(token=issue({"u": user.email}), user=person(user))
