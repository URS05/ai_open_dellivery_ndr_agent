import logging
import time
from datetime import datetime, timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import channels, tms
from app.brands import policy
from app.config import get_settings
from app.conversation import (
    IST,
    claim,
    note,
    open_case,
    opted_out,
    record,
    release,
    run_operation,
    say,
)
from app.db import BOOKED, Case, Checkpoint, Message, Operation, Sessions, SharedLimiter, now
from app.security import digest
from app.tms import TMS, TMSError

WAITING = ("awaiting_customer", "awaiting_confirmation")
FINISHED = ("resolved", "closed", "opted_out")

DELIVERY_CHECKS = 20
CALLING_HOURS = range(9, 21)

log = logging.getLogger(__name__)


def call(case: Case, at: datetime) -> None:
    allowed = get_settings().voice_enabled and policy(case.brand).voice
    if not (allowed and channels.enabled() and case.contact):
        return
    if at.astimezone(IST).hour not in CALLING_HOURS:
        return
    try:
        channels.call(case.contact, say(case, "reminder"), case.language)
        note(case, "called")
    except channels.ChannelError as error:
        log.warning("Call failed for case %s: %s", case.id, error)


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
        call(case, at)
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


def deliver_case(db: Session, case: Case) -> None:
    if not (channels.enabled() and case.contact):
        return
    final = say(case, "opted_out") if opted_out(db, case) else None
    for message in case.messages:
        if message.direction != "outbound" or message.sent_at:
            continue
        if final and message.text != final:
            continue
        try:
            channels.send(case.contact, message.text)
        except channels.ChannelError as error:
            log.warning("Sending failed for case %s: %s", case.id, error)
            return
        message.sent_at = now()
        db.commit()


def deliver(db: Session) -> None:
    if not channels.enabled():
        return
    unsent = select(Message.case_id).where(
        Message.direction == "outbound", Message.sent_at.is_(None)
    )
    for case_id in db.scalars(select(Case.id).where(Case.id.in_(unsent))).all():
        if case := claim(db, case_id):
            deliver_case(db, case)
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
        Case.status.in_(FINISHED),
        Case.created_at < cutoff,
        Case.id.in_(select(Message.case_id)),
    )
    for case in db.scalars(finished).all():
        db.execute(delete(Message).where(Message.case_id == case.id))
        case.draft, case.tms_api_key, case.contact = {}, "", None
    db.commit()


def adopt(db: Session, api_key: str, ndr: dict) -> None:
    try:
        open_case(db, digest(api_key), api_key, ndr, digest(ndr["customer"]["phone"]))
        db.commit()
    except IntegrityError:
        db.rollback()


def ingest(db: Session, make_tms, api_key: str) -> None:
    client, tenant = make_tms(api_key), digest(api_key)
    checkpoint = db.get(Checkpoint, tenant) or Checkpoint(tenant=tenant, page=1)
    db.add(checkpoint)
    page = checkpoint.page
    while page:
        data = client.open_deliveries(page)
        for ndr in data["data"]:
            adopt(db, api_key, ndr)
        page = data["next_page"]
        checkpoint = db.merge(Checkpoint(tenant=tenant, page=page or 1))
        db.commit()


def tick() -> None:
    key = get_settings().tms_api_key
    jobs = [follow_up, retry_opt_outs, check_deliveries, deliver, purge]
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
    tms.limiter = SharedLimiter(Sessions)
    while True:
        tick()
        time.sleep(get_settings().poll_seconds)


if __name__ == "__main__":
    main()
