import time
from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import (
    DateTime,
    ForeignKey,
    String,
    UniqueConstraint,
    create_engine,
    delete,
    func,
    select,
)
from sqlalchemy.orm import (
    DeclarativeBase,
    Mapped,
    defer,
    mapped_column,
    relationship,
    sessionmaker,
)
from sqlalchemy.types import TypeDecorator

from app.config import get_settings
from app.security import Encrypted, digest
from app.tms import RateLimiter


class UTCDateTime(TypeDecorator):
    impl = DateTime
    cache_ok = True

    def __init__(self):
        super().__init__(timezone=True)

    def process_result_value(self, value, dialect):
        return value and value.replace(tzinfo=value.tzinfo or UTC)


BOOKED = ("reattempt", "address_update", "prepaid")


def now() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    pass


class Case(Base):
    __tablename__ = "cases"
    __table_args__ = (UniqueConstraint("tenant", "ndr_id"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: uuid4().hex)
    tenant: Mapped[str] = mapped_column(String(64))
    ndr_id: Mapped[str] = mapped_column(String(64))
    awb: Mapped[str] = mapped_column(String(64), index=True)
    reason_code: Mapped[str] = mapped_column(String(40))
    brand: Mapped[str] = mapped_column(String(64))
    cod_amount: Mapped[int] = mapped_column()
    contact_hash: Mapped[str] = mapped_column(String(64), index=True)
    tms_api_key: Mapped[str] = mapped_column(Encrypted)
    language: Mapped[str] = mapped_column(String(8), default="en")
    language_locked: Mapped[bool] = mapped_column(default=False)
    status: Mapped[str] = mapped_column(String(24), default="awaiting_customer", index=True)
    outcome: Mapped[str | None] = mapped_column(String(24))
    draft: Mapped[dict] = mapped_column(Encrypted, default=dict)
    busy_until: Mapped[datetime | None] = mapped_column(UTCDateTime)
    reminded_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=now)

    attempted_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    delivered_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    model_reads: Mapped[int] = mapped_column(default=0)
    assignee: Mapped[str | None] = mapped_column(String(120))
    variant: Mapped[str | None] = mapped_column(String(1))
    contact: Mapped[str | None] = mapped_column(Encrypted)
    contact_key: Mapped[str | None] = mapped_column(String(64), index=True)

    messages: Mapped[list["Message"]] = relationship(order_by="Message.id")
    events: Mapped[list["Event"]] = relationship(order_by="Event.id")


class User(Base):
    __tablename__ = "users"

    email: Mapped[str] = mapped_column(String(120), primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    role: Mapped[str] = mapped_column(String(16))
    password_hash: Mapped[str] = mapped_column(String(200))
    active: Mapped[bool] = mapped_column(default=True)


class Event(Base):
    __tablename__ = "events"

    id: Mapped[int] = mapped_column(primary_key=True)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id"), index=True)
    kind: Mapped[str] = mapped_column(String(32))
    actor: Mapped[str] = mapped_column(String(80), default="Agent")
    at: Mapped[datetime] = mapped_column(UTCDateTime, default=now)


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id"), index=True)
    direction: Mapped[str] = mapped_column(String(8))
    text: Mapped[str] = mapped_column(Encrypted)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=now)
    sent_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    external_id: Mapped[str | None] = mapped_column(String(64), unique=True, index=True)


WITHOUT_SECRETS = (defer(Case.draft), defer(Case.tms_api_key), defer(Case.contact))


class Operation(Base):
    __tablename__ = "operations"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id"), index=True)
    kind: Mapped[str] = mapped_column(String(24))
    status: Mapped[str] = mapped_column(String(16), default="pending")
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=now)


class OptOut(Base):
    __tablename__ = "opt_outs"

    tenant: Mapped[str] = mapped_column(String(64), primary_key=True)
    contact_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=now)


class Checkpoint(Base):
    __tablename__ = "checkpoints"

    tenant: Mapped[str] = mapped_column(String(64), primary_key=True)
    page: Mapped[int] = mapped_column(default=1)


class TmsCall(Base):
    __tablename__ = "tms_calls"

    id: Mapped[int] = mapped_column(primary_key=True)
    key: Mapped[str] = mapped_column(String(64), index=True)
    at: Mapped[float] = mapped_column()


class SharedLimiter(RateLimiter):
    def __init__(self, sessions):
        self.sessions = sessions

    def delay(self, key: str, limit: int) -> float:
        hashed, current = digest(key), time.time()
        with self.sessions.begin() as db:
            if db.get_bind().dialect.name == "postgresql":
                db.execute(select(func.pg_advisory_xact_lock(func.hashtext(hashed))))
            db.execute(delete(TmsCall).where(TmsCall.key == hashed, TmsCall.at <= current - 60))
            count, oldest = db.execute(
                select(func.count(), func.min(TmsCall.at)).where(TmsCall.key == hashed)
            ).one()
            if count < limit:
                db.add(TmsCall(key=hashed, at=current))
                return 0
            return 60 - (current - oldest)


engine = create_engine(get_settings().database_url, pool_pre_ping=True)
Sessions = sessionmaker(engine, expire_on_commit=False)


def get_db():
    with Sessions() as db:
        yield db
