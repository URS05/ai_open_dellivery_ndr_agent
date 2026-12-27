import logging
import time
from datetime import datetime, timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.conversation import (
    claim,
    note,
    open_case,
    opted_out,
    record,
    release,
    run_operation,
    say,
)
from app.db import BOOKED, Case, Message, Operation, Sessions, now
from app.security import digest
from app.tms import TMS, TMSError

WAITING = ("awaiting_customer", "awaiting_confirmation")
FINISHED = ("resolved", "closed", "opted_out")

DELIVERY_CHECKS = 20

log = logging.getLogger(__name__)


def nudge(db: Session, case: Case, at: datetime) -> None:
    settings = get_settings()
    if opted_out(db, case):
        case.status = "opted_out"
        return
    if not case.messages or case.messages[-1].direction != "outbound":
        return
    last = max(filter(None, (case.messages[-1].created_at, case.reminded_at)))
    delay = settings.handoff_minutes if case.reminded_at else settings.reminder_minutes
    if at - last < timedelta(minutes=delay):
        return
    if case.reminded_at:
        case.status, case.outcome = "human_review", "no_reply"
        note(case, "handed_to_desk")
        return
    record(case, "outbound", say(case, "reminder"))
    case.reminded_at = at
    note(case, "reminded")


def follow_up(db: Session, at: datetime | None = None) -> None:
    at = at or now()
    for case_id in db.scalars(select(Case.id).where(Case.status.in_(WAITING))).all():
        if case := claim(db, case_id):
            nudge(db, case, at)
            release(db, case)


def retry_opt_outs(db: Session, make_tms=TMS) -> None:
    pending = (
        select(Case)
        .join(Operation, Operation.case_id == Case.id)
        .where(Operation.kind == "opt-out", Operation.status != "succeeded")
    )
    for case in db.scalars(pending).all():
        try:
            run_operation(db, make_tms(case.tms_api_key), case, "opt-out", {})
        except TMSError as error:
            log.warning("Opt out retry failed for case %s: %s", case.id, error)


def check_deliveries(db: Session, make_tms=TMS) -> None:
    booked = (
        select(Case)
        .where(Case.status == "resolved", Case.outcome.in_(BOOKED), Case.delivered_at.is_(None))
        .order_by(func.random())
        .limit(DELIVERY_CHECKS)
    )
    for case in db.scalars(booked).all():
        try:
            shipment = make_tms(case.tms_api_key).shipment(case.awb)
        except TMSError as error:
            log.warning("Delivery check failed for case %s: %s", case.id, error)
            continue
        if shipment["status"] == "DELIVERED":
            case.delivered_at = now()
            note(case, "delivered")
            db.commit()


def purge(db: Session, at: datetime | None = None) -> None:
    cutoff = (at or now()) - timedelta(days=get_settings().retention_days)
    finished = select(Case).where(
        Case.status.in_(FINISHED), Case.created_at < cutoff, Case.tms_api_key != ""
    )
    for case in db.scalars(finished).all():
        db.execute(delete(Message).where(Message.case_id == case.id))
        case.draft, case.tms_api_key = {}, ""
    db.commit()


def ingest(db: Session, make_tms, api_key: str) -> None:
    tms, page = make_tms(api_key), 1
    while page:
        data = tms.open_deliveries(page)
        for ndr in data["data"]:
            try:
                open_case(db, digest(api_key), api_key, ndr, digest(ndr["customer"]["phone"]))
                db.commit()
            except IntegrityError:
                db.rollback()
        page = data["next_page"]


def tick() -> None:
    key = get_settings().tms_api_key
    jobs = [follow_up, retry_opt_outs, check_deliveries, purge]
    if key:
        jobs.insert(0, lambda db: ingest(db, TMS, key.get_secret_value()))
    for job in jobs:
        try:
            with Sessions() as db:
                job(db)
        except Exception:
            log.exception("Worker job failed")


def main() -> None:
    logging.basicConfig(level=logging.WARNING)
    while True:
        tick()
        time.sleep(get_settings().poll_seconds)


if __name__ == "__main__":
    main()
