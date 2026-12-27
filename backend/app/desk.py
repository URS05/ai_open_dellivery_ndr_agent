import hmac
from datetime import timedelta
from statistics import median
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy import exists, func, or_, select
from sqlalchemy.orm import Session

from app import views
from app.api import Db, Inbound
from app.config import get_settings
from app.conversation import note, opted_out, record
from app.db import BOOKED, Case, Event, Message
from app.locking import locked


def require_desk(authorization: Annotated[str, Header()] = "") -> None:
    token = get_settings().ops_token
    if not token:
        raise HTTPException(404, "Not found")
    expected = f"Bearer {token.get_secret_value()}"
    if not hmac.compare_digest(authorization.encode(), expected.encode()):
        raise HTTPException(401, "Sign in to use the desk")


router = APIRouter(prefix="/api/ops", dependencies=[Depends(require_desk)])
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


@router.post("/cases/{case_id}/takeover")
def takeover(case_id: str, db: Db) -> views.Detail:
    with locked(db, case_id) as case:
        if opted_out(db, case):
            raise HTTPException(409, "This customer opted out")
        case.status = "human_takeover"
        note(case, "taken_over")
        db.commit()
        return views.detail(case)


@router.post("/cases/{case_id}/resume")
def resume(case_id: str, db: Db) -> views.Detail:
    with locked(db, case_id) as case:
        if case.status != "human_takeover":
            raise HTTPException(409, "Take over before resuming")
        case.status = "awaiting_confirmation" if "pending" in case.draft else "awaiting_customer"
        note(case, "handed_back")
        db.commit()
        return views.detail(case)


@router.post("/cases/{case_id}/messages")
def reply(case_id: str, body: Inbound, db: Db) -> views.Detail:
    with locked(db, case_id) as case:
        if case.status != "human_takeover" or opted_out(db, case):
            raise HTTPException(409, "Take over the conversation before sending")
        record(case, "outbound", body.text)
        note(case, "desk_replied")
        db.commit()
        return views.detail(case)


@router.post("/cases/{case_id}/close")
def close(case_id: str, db: Db) -> views.Detail:
    with locked(db, case_id) as case:
        if case.status != "human_takeover":
            raise HTTPException(409, "Take over before closing")
        case.status, case.outcome = "closed", "closed_by_desk"
        note(case, "closed_by_desk")
        db.commit()
        return views.detail(case)
