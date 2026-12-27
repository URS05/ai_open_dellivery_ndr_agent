from datetime import timedelta

from sqlalchemy import select

from app import worker
from app.db import Case, Operation, now


def later(minutes):
    return now() + timedelta(minutes=minutes)


def messages(sessions, case_id):
    with sessions() as db:
        return [m.text for m in db.get(Case, case_id).messages]


def test_one_reminder_then_the_desk(chat, sessions, make_tms):
    send = chat()
    with sessions() as db:
        worker.follow_up(db, later(10))
    assert len(messages(sessions, send.id)) == 1
    for minutes in (61, 62, 200, 300):
        with sessions() as db:
            worker.follow_up(db, later(minutes))
    assert len(messages(sessions, send.id)) == 2
    with sessions() as db:
        case = db.get(Case, send.id)
        assert (case.status, case.outcome) == ("human_review", "no_reply")


def test_no_reminder_after_opt_out(chat, sessions):
    send = chat()
    chat("AWB2")("STOP")
    with sessions() as db:
        worker.follow_up(db, later(61))
    assert len(messages(sessions, send.id)) == 1


def test_failed_opt_out_is_retried(chat, sandbox, sessions, make_tms):
    send = chat()
    sandbox.faults = ["error"] * 4
    send("STOP")
    assert not sandbox.shipments["AWB1"]["opted_out"]
    with sessions() as db:
        worker.retry_opt_outs(db, make_tms)
        assert db.scalar(select(Operation.status)) == "succeeded"
    assert sandbox.shipments["AWB1"]["opted_out"]


def test_polling_opens_each_failed_delivery_once(sandbox, sessions, make_tms):
    for number in range(3):
        sandbox.add(f"AWB{number}", phone=f"900000000{number}")
    for _ in range(2):
        with sessions() as db:
            worker.ingest(db, make_tms, "key-a")
    with sessions() as db:
        cases = db.scalars(select(Case)).all()
        assert len(cases) == 3
        assert all(len(case.messages) == 1 for case in cases)


def test_reminder_does_not_ask_for_a_day_when_waiting_for_yes(chat, sessions):
    send = chat(reason="COD_NOT_READY")
    send("I will pay online")
    with sessions() as db:
        worker.follow_up(db, later(61))
    assert "day" not in messages(sessions, send.id)[-1]
