from collections import Counter
from datetime import datetime, timedelta

from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app import channels
from app.assistant import providers
from app.conversation import IST
from app.db import BOOKED, WITHOUT_SECRETS, Case, Event, Message, Operation

CLOSED = ("written_rto", "closed_politely", "closed_by_desk", "opted_out")
BOOKINGS = ("written_reattempt", "written_address", "written_payment-mode")


class Group(BaseModel):
    name: str
    total: int
    booked: int


class Day(BaseModel):
    day: str
    opened: int
    booked: int
    closed: int


class Report(BaseModel):
    funnel: dict[str, int]
    daily: list[Day]
    reasons: list[Group]
    languages: list[Group]
    variants: list[Group]


class Health(BaseModel):
    channel: str
    model_providers: list[str]
    unknown_writes: int
    failed_writes: int
    pending_opt_outs: int
    unsent_messages: int
    last_case_at: datetime | None


def is_booked(case: Case) -> bool:
    return case.status == "resolved" and case.outcome in BOOKED


def grouped(cases: list[Case], field: str) -> list[Group]:
    values = [(getattr(case, field), is_booked(case)) for case in cases]
    totals = Counter(name for name, _ in values if name)
    booked = Counter(name for name, done in values if name and done)
    return [Group(name=n, total=t, booked=booked[n]) for n, t in totals.most_common()]


def report(db: Session, days: int, at: datetime) -> Report:
    first = at.astimezone(IST).date() - timedelta(days=days - 1)
    start = datetime.combine(first, datetime.min.time(), IST).astimezone(at.tzinfo)
    recent = select(Case).options(*WITHOUT_SECRETS).where(Case.created_at >= start)
    cases = list(db.scalars(recent))
    replied = set(db.scalars(select(Message.case_id).where(Message.direction == "inbound")))
    events = db.execute(
        select(Event.kind, Event.at).where(Event.at >= start, Event.kind.in_(BOOKINGS + CLOSED))
    ).all()

    def tally(moments) -> Counter:
        return Counter(moment.astimezone(IST).date() for moment in moments)

    opened = tally(case.created_at for case in cases)
    booked = tally(moment for kind, moment in events if kind in BOOKINGS)
    closed = tally(moment for kind, moment in events if kind in CLOSED)
    return Report(
        funnel={
            "opened": len(cases),
            "replied": sum(case.id in replied for case in cases),
            "booked": sum(map(is_booked, cases)),
            "delivered": sum(bool(case.delivered_at) for case in cases),
        },
        daily=[
            Day(day=d.isoformat(), opened=opened[d], booked=booked[d], closed=closed[d])
            for d in (first + timedelta(days=offset) for offset in range(days))
        ],
        reasons=grouped(cases, "reason_code"),
        languages=grouped(cases, "language"),
        variants=sorted(grouped(cases, "variant"), key=lambda group: group.name),
    )


def operations(db: Session, *where) -> int:
    return db.scalar(select(func.count()).select_from(Operation).where(*where)) or 0


def health(db: Session) -> Health:
    unsent = 0
    if channels.enabled():
        counted = db.scalar(
            select(func.count())
            .select_from(Message)
            .join(Case, Case.id == Message.case_id)
            .where(
                Message.direction == "outbound",
                Message.sent_at.is_(None),
                Case.contact.is_not(None),
            )
        )
        unsent = counted or 0
    opt_out_pending = or_(Operation.status == "unknown", Operation.status == "pending")
    return Health(
        channel="twilio" if channels.enabled() else "web",
        model_providers=[name for name, _ in providers()],
        unknown_writes=operations(db, Operation.status == "unknown"),
        failed_writes=operations(db, Operation.status == "failed"),
        pending_opt_outs=operations(db, Operation.kind == "opt-out", opt_out_pending),
        unsent_messages=unsent,
        last_case_at=db.scalar(select(func.max(Case.created_at))),
    )
