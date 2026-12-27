import hmac
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy import exists, func, select
from sqlalchemy.orm import Session

from app import views
from app.api import Db, Inbound
from app.config import get_settings
from app.conversation import opted_out, record
from app.db import Case, Message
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
NEEDS_DESK = Case.status.in_(("human_review", "human_takeover"))


@router.get("/cases")
def cases(db: Db) -> list[views.Summary]:
    rows = db.scalars(select(Case).order_by(NEEDS_DESK.desc(), Case.created_at).limit(BOARD_LIMIT))
    return [views.summary(case) for case in rows]


def count(db: Session, *where) -> int:
    return db.scalar(select(func.count()).select_from(Case).where(*where))


@router.get("/metrics")
def metrics(db: Db) -> dict[str, int]:
    replied = exists().where(Message.case_id == Case.id, Message.direction == "inbound")
    return {
        "total": count(db),
        "replied": count(db, replied),
        "booked": count(db, Case.status == "resolved", Case.outcome.in_(views.BOOKED)),
        "needs_desk": count(db, NEEDS_DESK),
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
        db.commit()
        return views.detail(case)


@router.post("/cases/{case_id}/resume")
def resume(case_id: str, db: Db) -> views.Detail:
    with locked(db, case_id) as case:
        if case.status != "human_takeover":
            raise HTTPException(409, "Take over before resuming")
        case.status = "awaiting_confirmation" if "pending" in case.draft else "awaiting_customer"
        db.commit()
        return views.detail(case)


@router.post("/cases/{case_id}/messages")
def reply(case_id: str, body: Inbound, db: Db) -> views.Detail:
    with locked(db, case_id) as case:
        if case.status != "human_takeover" or opted_out(db, case):
            raise HTTPException(409, "Take over the conversation before sending")
        record(case, "outbound", body.text)
        db.commit()
        return views.detail(case)
