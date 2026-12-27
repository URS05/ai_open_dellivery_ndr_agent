from datetime import UTC, date, datetime, timedelta
from statistics import median

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import exists, func, select
from sqlalchemy.orm import Session

from app import analytics, conversation, users, views
from app.api import Db, Inbound, MakeTMS
from app.auth import Person, person
from app.brands import policy
from app.config import get_settings
from app.conversation import note, opted_out, record
from app.db import WITHOUT_SECRETS, Case, Event, Message, User
from app.domain import (
    BOOKED,
    BOOKING_EVENTS,
    CLOSING_EVENTS,
    DESK,
    FINISHED,
    Action,
    Role,
    Slot,
    Status,
)
from app.locking import locked
from app.users import Me, at_least
from app.worker import deliver_case

router = APIRouter(prefix="/api/ops", dependencies=[Depends(users.current_user)])
BOARD_LIMIT = 500
REACH_TARGET = timedelta(minutes=30)
NEEDS_DESK = Case.status.in_(DESK)


def latest_messages(db: Session, case_ids: list[str]) -> dict[str, Message]:
    newest = select(func.max(Message.id)).where(Message.case_id.in_(case_ids))
    rows = db.scalars(select(Message).where(Message.id.in_(newest.group_by(Message.case_id))))
    return {message.case_id: message for message in rows}


@router.get("/cases")
def cases(db: Db) -> list[views.Summary]:
    query = select(Case).options(*WITHOUT_SECRETS).order_by(NEEDS_DESK.desc(), Case.created_at)
    rows = db.scalars(query.limit(BOARD_LIMIT)).all()
    last = latest_messages(db, [case.id for case in rows])
    return [views.summary(case, last.get(case.id)) for case in rows]


def count(db: Session, *where) -> int:
    return db.scalar(select(func.count()).select_from(Case).where(*where)) or 0


def reached_in_time(db: Session) -> int:
    first = (
        select(Case.attempted_at, func.min(Message.created_at))
        .join(Message, Message.case_id == Case.id)
        .where(Message.direction == "outbound")
        .group_by(Case.id, Case.attempted_at)
    )
    return sum(
        tried is not None and sent - tried <= REACH_TARGET for tried, sent in db.execute(first)
    )


def median_resolve_minutes(db: Session) -> int | None:
    ended = Event.kind.in_(BOOKING_EVENTS + CLOSING_EVENTS)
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
    booked = count(db, Case.status == Status.RESOLVED, Case.outcome.in_(BOOKED))
    settings = get_settings()
    reads = db.scalar(select(func.sum(Case.model_reads))) or 0
    sent = db.scalar(select(func.count()).where(Message.direction == "outbound")) or 0
    spent = reads * settings.model_read_cost_inr + sent * settings.message_cost_inr
    rescued = count(db, Case.delivered_at.is_not(None))
    return {
        "total": count(db),
        "replied": count(db, replied),
        "booked": booked,
        "needs_desk": count(db, NEEDS_DESK),
        "rescued": rescued,
        "contacted_in_30_min": reached_in_time(db),
        "median_resolve_minutes": median_resolve_minutes(db),
        "cost_per_booking_inr": round(spent / booked, 2) if booked else None,
        "cost_per_rescue_inr": round(spent / rescued, 2) if rescued else None,
    }


@router.get("/analytics")
def report(db: Db, days: int = Query(30, ge=1, le=90)) -> analytics.Report:
    return analytics.report(db, days, datetime.now(UTC))


@router.get("/health")
def system(db: Db) -> analytics.Health:
    return analytics.health(db)


@router.get("/cases/{case_id}")
def case_detail(case_id: str, db: Db, user: Me) -> views.Detail:
    if not (case := db.get(Case, case_id)):
        raise HTTPException(404, "Conversation not found")
    return views.detail(case, user)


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
    if case.status != Status.HUMAN_TAKEOVER:
        raise HTTPException(409, "Take over the conversation first")


def saved(db: Session, case: Case, kind: str, user: User) -> views.Detail:
    note(case, kind, user.name)
    db.commit()
    return views.detail(case, user)


@router.get("/me")
def me(user: Me) -> Person:
    return person(user)


@router.get("/users", dependencies=[at_least("supervisor")])
def people(db: Db) -> list[Person]:
    return [person(user) for user in db.scalars(select(User).order_by(User.name))]


@router.post("/users", dependencies=[at_least("admin")])
def add_person(body: NewPerson, db: Db) -> Person:
    if db.get(User, body.email.lower()):
        raise HTTPException(409, "That email already has an account")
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
        if case.status in FINISHED:
            case.draft = {**case.draft, "finished": case.status}
        case.status, case.assignee = "human_takeover", user.email
        return saved(db, case, "taken_over", user)


@router.post("/cases/{case_id}/resume")
def resume(case_id: str, db: Db, user: Me) -> views.Detail:
    with locked(db, case_id) as case:
        taken(case, user)
        case.draft = {k: v for k, v in case.draft.items() if k not in ("pending", "asking")}
        case.status = case.draft.pop("finished", Status.AWAITING_CUSTOMER)
        return saved(db, case, "handed_back", user)


@router.post("/cases/{case_id}/messages")
def reply(case_id: str, body: Inbound, db: Db, user: Me) -> views.Detail:
    with locked(db, case_id) as case:
        taken(case, user)
        if opted_out(db, case):
            raise HTTPException(409, "This customer opted out")
        record(case, "outbound", body.text)
        deliver_case(db, case)
        return saved(db, case, "desk_replied", user)


@router.post("/cases/{case_id}/close")
def close(case_id: str, db: Db, user: Me) -> views.Detail:
    with locked(db, case_id) as case:
        taken(case, user)
        case.status, case.outcome = Status.CLOSED, "closed_by_desk"
        return saved(db, case, "closed_by_desk", user)


class DeskAction(BaseModel):
    kind: Action
    day: date | None = Field(None, alias="date")
    slot: Slot | None = None
    line1: str | None = Field(None, min_length=3, max_length=200)
    landmark: str | None = Field(None, min_length=2, max_length=100)
    pincode: str | None = Field(None, pattern=r"^[1-9]\d{5}$")


def action_body(tms, case: Case, action: DeskAction) -> dict:
    if action.kind not in policy(case.brand).actions:
        raise HTTPException(422, "This brand does not allow that action")
    if action.kind == "reattempt":
        today = conversation.today_ist()
        if not (action.day and action.slot and conversation.deliverable(action.day, today)):
            raise HTTPException(422, "Choose a delivery day in the next 3 days, not a Sunday")
        return {"date": action.day.isoformat(), "slot": action.slot}
    if action.kind == "address":
        address = {name: getattr(action, name) for name in conversation.ADDRESS_FIELDS}
        if not all(address.values()) or not tms.serviceable(action.pincode):
            raise HTTPException(422, "Enter a full address with a serviceable pincode")
        return {**address, "city": case.draft["city"]}
    if action.kind == "rto":
        return {"reason": "Customer declined the shipment"}
    return {"mode": "prepaid"}


@router.post("/cases/{case_id}/action", dependencies=[at_least("supervisor")])
def act(case_id: str, action: DeskAction, db: Db, user: Me, make_tms: MakeTMS) -> views.Detail:
    with locked(db, case_id) as case:
        taken(case, user)
        if opted_out(db, case):
            raise HTTPException(409, "This customer opted out")
        tms = make_tms(case.tms_api_key)
        body = action_body(tms, case, action)
        case.draft = {**case.draft, "pending": {"kind": action.kind, "body": body}}
        reply = conversation.confirm(db, tms, case, conversation.today_ist())
        record(case, "outbound", reply)
        deliver_case(db, case)
        return saved(db, case, "desk_action", user)
