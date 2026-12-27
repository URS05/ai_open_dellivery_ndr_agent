from datetime import timedelta
from statistics import median

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import exists, func, or_, select
from sqlalchemy.orm import Session

from app import users, views
from app.api import Db, Inbound
from app.auth import Person, person
from app.config import get_settings
from app.conversation import note, opted_out, record
from app.db import BOOKED, Case, Event, Message, User
from app.locking import locked
from app.users import Me, Role, at_least

router = APIRouter(prefix="/api/ops", dependencies=[Depends(users.current_user)])
BOARD_LIMIT = 500
REACH_TARGET = timedelta(minutes=30)
ENDINGS = ("opted_out", "closed_politely", "closed_by_desk")
NEEDS_DESK = Case.status.in_(("human_review", "human_takeover"))


@router.get("/cases")
def cases(db: Db) -> list[views.Summary]:
    rows = db.scalars(select(Case).order_by(NEEDS_DESK.desc(), Case.created_at).limit(BOARD_LIMIT))
    return [views.summary(case) for case in rows]


def count(db: Session, *where) -> int:
    return db.scalar(select(func.count()).select_from(Case).where(*where))


def reached_in_time(db: Session) -> int:
    first = (
        select(Case.attempted_at, func.min(Message.created_at))
        .join(Message, Message.case_id == Case.id)
        .where(Message.direction == "outbound")
        .group_by(Case.id, Case.attempted_at)
    )
    return sum(bool(tried) and sent - tried <= REACH_TARGET for tried, sent in db.execute(first))


def median_resolve_minutes(db: Session) -> int | None:
    ended = or_(Event.kind.startswith("written_"), Event.kind.in_(ENDINGS))
    first = (
        select(Case.created_at, func.min(Event.at))
        .join(Event, Event.case_id == Case.id)
        .where(ended)
        .group_by(Case.id, Case.created_at)
    )
    minutes = [(end - start).total_seconds() / 60 for start, end in db.execute(first)]
    return round(median(minutes)) if minutes else None


@router.get("/metrics")
def metrics(db: Db) -> dict[str, int | float | None]:
    replied = exists().where(Message.case_id == Case.id, Message.direction == "inbound")
    booked = count(db, Case.status == "resolved", Case.outcome.in_(BOOKED))
    spent = (
        db.scalar(select(func.sum(Case.model_reads))) or 0
    ) * get_settings().model_read_cost_inr
    return {
        "total": count(db),
        "replied": count(db, replied),
        "booked": booked,
        "needs_desk": count(db, NEEDS_DESK),
        "rescued": count(db, Case.delivered_at.is_not(None)),
        "contacted_in_30_min": reached_in_time(db),
        "median_resolve_minutes": median_resolve_minutes(db),
        "model_cost_per_booking_inr": round(spent / booked, 2) if booked else None,
    }


@router.get("/cases/{case_id}")
def case_detail(case_id: str, db: Db) -> views.Detail:
    if not (case := db.get(Case, case_id)):
        raise HTTPException(404, "Conversation not found")
    return views.detail(case)


class NewPerson(BaseModel):
    email: str = Field(min_length=3, max_length=120)
    name: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=12, max_length=200)
    role: Role


class Assignment(BaseModel):
    email: str


def owned(case: Case, user: User) -> None:
    if user.role == "operator" and case.assignee not in (None, user.email):
        raise HTTPException(403, "A colleague has this case")


def taken(case: Case, user: User) -> None:
    owned(case, user)
    if case.status != "human_takeover":
        raise HTTPException(409, "Take over the conversation first")


def saved(db: Session, case: Case, kind: str, user: User) -> views.Detail:
    note(case, kind, user.name)
    db.commit()
    return views.detail(case)


@router.get("/me")
def me(user: Me) -> Person:
    return person(user)


@router.get("/users", dependencies=[at_least("supervisor")])
def people(db: Db) -> list[Person]:
    return [person(user) for user in db.scalars(select(User).order_by(User.name))]


@router.post("/users", dependencies=[at_least("admin")])
def add_person(body: NewPerson, db: Db) -> Person:
    return person(users.create(db, body.email, body.name, body.password, body.role))


@router.post("/users/{email}/disable", dependencies=[at_least("admin")])
def disable(email: str, db: Db, user: Me) -> Person:
    target = db.get(User, email.lower())
    if not target or target.email == user.email:
        raise HTTPException(409, "That account cannot be disabled")
    target.active = False
    db.commit()
    return person(target)


@router.post("/cases/{case_id}/assign")
def assign(case_id: str, body: Assignment, db: Db, user: Me) -> views.Detail:
    with locked(db, case_id) as case:
        owned(case, user)
        if user.role == "operator" and body.email != user.email:
            raise HTTPException(403, "Operators can only assign themselves")
        if not db.get(User, body.email):
            raise HTTPException(404, "No such person")
        case.assignee = body.email
        return saved(db, case, "assigned", user)


@router.post("/cases/{case_id}/takeover")
def takeover(case_id: str, db: Db, user: Me) -> views.Detail:
    with locked(db, case_id) as case:
        owned(case, user)
        if opted_out(db, case):
            raise HTTPException(409, "This customer opted out")
        case.status, case.assignee = "human_takeover", user.email
        return saved(db, case, "taken_over", user)


@router.post("/cases/{case_id}/resume")
def resume(case_id: str, db: Db, user: Me) -> views.Detail:
    with locked(db, case_id) as case:
        taken(case, user)
        case.status = "awaiting_confirmation" if "pending" in case.draft else "awaiting_customer"
        return saved(db, case, "handed_back", user)


@router.post("/cases/{case_id}/messages")
def reply(case_id: str, body: Inbound, db: Db, user: Me) -> views.Detail:
    with locked(db, case_id) as case:
        taken(case, user)
        if opted_out(db, case):
            raise HTTPException(409, "This customer opted out")
        record(case, "outbound", body.text)
        return saved(db, case, "desk_replied", user)


@router.post("/cases/{case_id}/close")
def close(case_id: str, db: Db, user: Me) -> views.Detail:
    with locked(db, case_id) as case:
        taken(case, user)
        case.status, case.outcome = "closed", "closed_by_desk"
        return saved(db, case, "closed_by_desk", user)
