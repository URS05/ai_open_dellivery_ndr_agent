import hashlib
import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app import channels
from app.assistant import enrich
from app.brands import policy
from app.config import get_settings
from app.db import Case, Event, Message, Operation, OptOut, now
from app.domain import ANSWERED, WAITING, Status
from app.language import Reading, affirms, read
from app.security import digest
from app.tms import TMS, TMSRejected, TMSUnavailable

REPLIES = json.loads((Path(__file__).parent / "replies.json").read_text())
IST = timezone(timedelta(hours=5, minutes=30))
MAX_UNCLEAR = 3
TURN_LEASE = timedelta(minutes=5)
ADDRESS_FIELDS = ("line1", "landmark", "pincode")
OUTCOMES = {
    "reattempt": "reattempt",
    "address": "address_update",
    "payment-mode": "prepaid",
    "rto": "rto",
}
DONE = {
    "reattempt": "done_reattempt",
    "address": "done_address",
    "payment-mode": "done_prepaid",
    "rto": "done_rto",
}


def today_ist() -> date:
    return datetime.now(IST).date()


def deliverable(day: date, today: date) -> bool:
    return today <= day <= today + timedelta(3) and day.weekday() != 6


def say(case: Case, key: str, language: str | None = None, **values) -> str:
    language = language or case.language
    replies = REPLIES[language] | policy(case.brand).wording(language)
    if "slot" in values:
        values["slot"] = replies[values["slot"]]
    if "date" in values:
        values["date"] = date.fromisoformat(values["date"]).strftime("%d-%m-%Y")
    return replies[key].format(**values)


def claim(db: Session, case_id: str) -> Case | None:
    claimed = db.connection().execute(
        update(Case)
        .where(Case.id == case_id, or_(Case.busy_until.is_(None), Case.busy_until < now()))
        .values(busy_until=now() + TURN_LEASE)
    )
    db.commit()
    return db.get(Case, case_id, populate_existing=True) if claimed.rowcount else None


def release(db: Session, case: Case) -> None:
    case.busy_until = None
    db.commit()


def record(case: Case, direction: str, text: str) -> None:
    case.messages.append(Message(direction=direction, text=text))


def note(case: Case, kind: str, actor: str = "Agent") -> None:
    case.events.append(Event(kind=kind, actor=actor))


def operation_key(case: Case, kind: str, body: dict, sequence: int) -> str:
    payload = json.dumps([case.tenant, case.id, kind, body, sequence], sort_keys=True)
    return hashlib.sha256(payload.encode()).hexdigest()


def run_operation(db: Session, tms: TMS, case: Case, kind: str, body: dict) -> dict:
    done = select(func.count()).where(
        Operation.case_id == case.id, Operation.status == "succeeded", Operation.kind != "opt-out"
    )
    sequence = 0 if kind == "opt-out" else db.scalar(done) or 0
    key = operation_key(case, kind, body, sequence)
    operation = db.get(Operation, key)
    resume = operation is not None
    if not operation:
        operation = Operation(key=key, case_id=case.id, kind=kind)
        db.add(operation)
    db.commit()
    try:
        shipment = tms.write(kind, case.awb, body, key, resume=resume)
    except TMSRejected:
        operation.status = "failed"
        db.commit()
        raise
    except TMSUnavailable:
        operation.status = "unknown"
        db.commit()
        raise
    operation.status = "succeeded"
    db.commit()
    return shipment


def opted_out(db: Session, case: Case) -> bool:
    return db.get(OptOut, (case.tenant, case.contact_hash)) is not None


def opt_out(db: Session, tms: TMS, case: Case) -> str:
    db.add(OptOut(tenant=case.tenant, contact_hash=case.contact_hash))
    case.status, case.outcome = Status.OPTED_OUT, "opt_out"
    note(case, "opted_out")
    db.commit()
    try:
        run_operation(db, tms, case, "opt-out", {})
    except (TMSRejected, TMSUnavailable):
        pass
    return say(case, "opted_out")


def ask(case: Case, key: str, **draft) -> str:
    kept = {k: v for k, v in case.draft.items() if k not in ("pending", "asking")}
    case.draft = {**kept, **draft}
    case.status = Status.AWAITING_CUSTOMER
    return say(case, key)


def next_question(case: Case) -> str:
    return ask(case, "ask_line1" if case.reason_code == "ADDRESS_ISSUE" else "ask_date")


def propose(case: Case, kind: str, body: dict) -> str:
    if kind not in policy(case.brand).actions:
        case.draft = {k: v for k, v in case.draft.items() if k != "pending"}
        case.status = Status.HUMAN_REVIEW
        note(case, "handed_to_desk")
        return say(case, "handoff")
    if case.draft.get("pending") != {"kind": kind, "body": body}:
        note(case, f"proposed_{kind}")
    case.draft = {**case.draft, "pending": {"kind": kind, "body": body}}
    case.status = Status.AWAITING_CONFIRMATION
    return confirmation(case, kind, body)


def confirmation(case: Case, kind: str, body: dict, language: str | None = None) -> str:
    if kind == "reattempt":
        return say(case, "confirm_reattempt", language, **body)
    if kind == "address":
        address = ", ".join(body[field] for field in ADDRESS_FIELDS)
        return say(case, "confirm_address", language, address=address)
    return say(case, "confirm_rto" if kind == "rto" else "confirm_prepaid", language)


def just_asked(case: Case, pending: dict) -> bool:
    last = next((m.text for m in reversed(case.messages) if m.direction == "outbound"), None)
    return any(last == confirmation(case, **pending, language=name) for name in REPLIES)


def confirm(db: Session, tms: TMS, case: Case, today: date) -> str:
    pending = case.draft["pending"]
    kind, body = pending["kind"], pending["body"]
    if kind == "reattempt" and not deliverable(date.fromisoformat(body["date"]), today):
        return ask(case, "ask_date")
    case.draft = {k: v for k, v in case.draft.items() if k != "pending"}
    try:
        shipment = run_operation(db, tms, case, kind, body)
    except (TMSRejected, TMSUnavailable) as error:
        state = "rejected" if isinstance(error, TMSRejected) else "unknown"
        case.draft = {**case.draft, "change": {**pending, "state": state}}
        case.status = Status.HUMAN_REVIEW
        note(case, f"{state}_{kind}")
        return say(case, "unavailable")
    case.draft = {**case.draft, "change": {**pending, "state": "written"}}
    case.status, case.outcome = Status.RESOLVED, OUTCOMES[kind]
    note(case, f"written_{kind}")
    values = body if kind == "reattempt" else {}
    if kind == "payment-mode":
        link = shipment.get("payment_link")
        if not link:
            case.status = Status.HUMAN_REVIEW
            return say(case, "unavailable")
        values = {"link": link}
    return say(case, DONE[kind], **values)


def address_fields(case: Case, reading: Reading, text: str) -> dict:
    found = {f: getattr(reading, f) for f in ADDRESS_FIELDS if getattr(reading, f)}
    anchored = reading.pincode or reading.landmark
    if not anchored and (case.reason_code != "ADDRESS_ISSUE" or reading.day or reading.slot):
        found.pop("line1", None)
    if not found and case.draft.get("asking") == "landmark":
        if not (reading.intents or reading.question):
            found = {"landmark": text.strip()}
    return found


def collect_address(tms: TMS, case: Case, reading: Reading, text: str) -> str | None:
    found = address_fields(case, reading, text)
    if not found:
        return None
    address = {**case.draft.get("address", {}), **found}
    if "pincode" in found and not tms.serviceable(found["pincode"]):
        del address["pincode"]
        return ask(case, "unserviceable", address=address)
    missing = next((f for f in ADDRESS_FIELDS if f not in address), None)
    if missing:
        return ask(case, f"ask_{missing}", address=address, asking=missing)
    case.draft = {**case.draft, "address": address}
    return propose(case, "address", {**address, "city": case.draft["city"]})


def collect_schedule(case: Case, reading: Reading, today: date) -> str | None:
    if not (reading.day or reading.slot):
        return None
    if reading.question and not reading.slot:
        return None
    day = reading.day.isoformat() if reading.day else case.draft.get("date")
    slot = reading.slot or case.draft.get("slot")
    if day and not deliverable(date.fromisoformat(day), today):
        return ask(case, "ask_date", date=None, slot=slot)
    if not day or not slot:
        return ask(case, "ask_slot" if day else "ask_date", date=day, slot=slot)
    case.draft = {**case.draft, "date": day, "slot": slot}
    return propose(case, "reattempt", {"date": day, "slot": slot})


def current_question(case: Case) -> str:
    if case.status in ANSWERED:
        return say(case, "already_done")
    if case.status == Status.HUMAN_REVIEW:
        return say(case, "handoff")
    if pending := case.draft.get("pending"):
        return propose(case, pending["kind"], pending["body"])
    if asking := case.draft.get("asking"):
        return say(case, f"ask_{asking}")
    return say(case, "ask_slot" if case.draft.get("date") else f"open_{case.reason_code}")


def pick_language(case: Case, language: str) -> None:
    if language in policy(case.brand).languages:
        case.language, case.language_locked = language, True


def set_language(db: Session, case: Case, language: str) -> None:
    pick_language(case, language)
    if case.status != Status.HUMAN_TAKEOVER and not opted_out(db, case):
        question = current_question(case)
        if not case.messages or case.messages[-1].text != question:
            record(case, "outbound", question)
    db.commit()


def clarify(case: Case) -> str:
    unclear = case.draft.get("unclear", 0) + 1
    case.draft = {**case.draft, "unclear": unclear}
    if unclear >= MAX_UNCLEAR:
        case.status = Status.HUMAN_REVIEW
        note(case, "handed_to_desk")
        return say(case, "handoff")
    return say(case, "clarify")


def decide(
    db: Session, tms: TMS, case: Case, text: str, reading: Reading, today: date
) -> str | None:
    intents = reading.intents
    if opted_out(db, case):
        return None
    if "stop" in intents:
        return opt_out(db, tms, case)
    if case.status == Status.HUMAN_TAKEOVER:
        return None
    if reading.wants and not (intents or reading.day or reading.slot):
        return current_question(case)
    if case.status in ANSWERED:
        return say(case, "already_done")
    if "abuse" in intents:
        case.status, case.outcome = Status.CLOSED, "close_politely"
        note(case, "closed_politely")
        return say(case, "closing")
    if case.status == Status.HUMAN_REVIEW:
        return say(case, "handoff")
    if "discount" in intents:
        case.outcome = "no_promise"
        return say(case, "no_offer")
    pending = case.draft.get("pending")
    if pending and affirms(text):
        if just_asked(case, pending):
            return confirm(db, tms, case, today)
        return propose(case, pending["kind"], pending["body"])
    if "refusal" in intents and not (reading.day and reading.slot):
        return propose(case, "rto", {"reason": "Customer declined the shipment"})
    if reply := collect_address(tms, case, reading, text):
        return reply
    if reply := collect_schedule(case, reading, today):
        return reply
    if "prepaid" in intents:
        return propose(case, "payment-mode", {"mode": "prepaid"})
    if pending and "no" in intents:
        if pending["kind"] == "rto":
            return next_question(case)
        case.draft = {"city": case.draft["city"]}
        case.status = Status.AWAITING_CUSTOMER
        return clarify(case)
    if not pending and "yes" in intents:
        return next_question(case)
    if reading.question:
        case.outcome = "redirect"
        return say(case, "redirect")
    return clarify(case)


def take_turn(db: Session, tms: TMS, case: Case, text: str, today: date | None = None) -> list[str]:
    today = today or today_ist()
    reading = read(text, today)
    if case.status in WAITING and not opted_out(db, case):
        asking = bool(case.draft.get("asking"))
        reading = enrich(reading, text, case.reason_code, today, asking)
    case.reminded_at = None
    case.model_reads += reading.asked_model
    if reading.wants:
        pick_language(case, reading.wants)
    elif not case.language_locked and reading.language in policy(case.brand).languages:
        case.language = reading.language
    record(case, "inbound", text)
    db.commit()
    try:
        reply = decide(db, tms, case, text, reading, today)
    except TMSUnavailable:
        case.status = Status.HUMAN_REVIEW
        reply = say(case, "unavailable")
    if reply:
        record(case, "outbound", reply)
    db.commit()
    return [reply] if reply else []


def stop_while_busy(db: Session, case_id: str, text: str) -> list[str]:
    case = db.get_one(Case, case_id)
    if opted_out(db, case):
        return []
    reply = say(case, "opted_out")
    db.add(OptOut(tenant=case.tenant, contact_hash=case.contact_hash))
    db.add(Operation(key=operation_key(case, "opt-out", {}, 0), case_id=case.id, kind="opt-out"))
    db.add(Message(case_id=case.id, direction="inbound", text=text))
    db.add(Message(case_id=case.id, direction="outbound", text=reply))
    db.add(Event(case_id=case.id, kind="opted_out"))
    db.commit()
    return [reply]


def open_case(db: Session, tenant: str, api_key: str, ndr: dict, contact_hash: str) -> Case:
    case = db.scalar(select(Case).where(Case.tenant == tenant, Case.ndr_id == ndr["ndr_id"]))
    if case:
        case.tms_api_key = api_key
        return case
    case = Case(
        tenant=tenant,
        ndr_id=ndr["ndr_id"],
        awb=ndr["awb"],
        reason_code=ndr["reason_code"],
        contact_hash=contact_hash,
        brand=ndr["brand"],
        cod_amount=ndr["cod_amount"],
        attempted_at=datetime.fromisoformat(ndr["attempted_at"]) if "attempted_at" in ndr else None,
        tms_api_key=api_key,
        language=ndr["customer"].get("preferred_language") or "en",
        draft={"city": ndr["address"]["city"]},
        model_reads=0,
    )
    languages = policy(case.brand).languages
    if case.language not in languages:
        case.language = languages[0]
    if channels.enabled():
        case.contact = ndr["customer"]["phone"]
        case.contact_key = channels.contact_key(case.contact)
    if get_settings().ab_openings and case.reason_code != "ADDRESS_ISSUE":
        case.variant = "AB"[int(digest(f"{tenant}:{case.ndr_id}"), 16) % 2]
    db.add(case)
    db.flush()
    if not opted_out(db, case):
        opening = say(case, f"open_{case.reason_code}")
        if case.variant == "B":
            opening = f"{opening} {say(case, 'hint')}"
        record(case, "outbound", opening)
        note(case, "opened")
    return case
