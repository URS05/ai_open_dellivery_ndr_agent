from datetime import timedelta

import httpx
import pytest
from sqlalchemy import select

from app import assistant, conversation, locking, tms, worker
from app.db import Case, OptOut, now
from tests.conftest import AUTH, bearer


def proposed(chat):
    send = chat()
    send("tomorrow evening")
    return send


@pytest.mark.parametrize(
    "text",
    [
        "not sure",
        "that is not correct",
        "don't confirm it",
        "ok cancel",
        "is this correct?",
        "yes but to my office address",
        "ok wait",
    ],
)
def test_only_a_plain_yes_writes(chat, sandbox, text):
    proposed(chat)(text)
    assert "reattempt" not in sandbox.writes


@pytest.mark.parametrize(
    "text",
    ["yes", "Yes, correct", "ok please book it", "Haan sahi hai", "हाँ, सही है", "ஆம், சரி"],
)
def test_a_plain_yes_still_writes(chat, sandbox, text):
    proposed(chat)(text)
    assert sandbox.writes == ["reattempt"]


def test_a_yes_to_something_else_asks_again(chat, sandbox):
    send = proposed(chat)
    send("any discount")
    assert "Should I book it?" in send("ok")[0]
    assert sandbox.writes == []
    send("yes")
    assert sandbox.writes == ["reattempt"]


@pytest.mark.parametrize(
    "text", ["please stop", "ok please stop", "Pls STOP.", "bas stop karo", "stop kar do"]
)
def test_polite_stops_are_stops(chat, sandbox, text):
    proposed(chat)(text)
    assert sandbox.writes == ["opt-out"]


def test_a_landmark_by_a_bus_stop_is_not_a_stop(chat, sandbox):
    send = chat(reason="ADDRESS_ISSUE")
    send("Flat 3, Park Road, near bus stop, pincode 560038")
    assert sandbox.writes == []


def test_stop_is_kept_while_the_case_is_busy(client, chat, sessions):
    send = chat()
    with sessions() as db:
        assert conversation.claim(db, send.id)
    path = f"/api/chat/{send.token}/messages"
    assert client.post(path, json={"text": "tomorrow"}).status_code == 409
    reply = client.post(path, json={"text": "STOP"})
    assert reply.status_code == 200
    assert "will not get any more" in reply.json()["messages"][-1]["text"]
    with sessions() as db:
        assert db.scalars(select(OptOut)).all()


def test_a_busy_case_is_waited_for_when_asked(sessions, chat, monkeypatch):
    send = chat()
    with sessions() as db:
        case = conversation.claim(db, send.id)

        def free(_):
            with sessions() as other:
                conversation.release(other, other.get(Case, case.id))

        monkeypatch.setattr(locking, "sleep", free)
    with sessions() as db, locking.locked(db, send.id, wait=5) as again:
        assert again.id == send.id


def desk(client, send, action, body=None):
    return client.post(f"/api/ops/cases/{send.id}/{action}", json=body, headers=AUTH)


def test_handing_back_drops_the_old_proposal(client, chat, sandbox):
    send = proposed(chat)
    desk(client, send, "takeover")
    desk(client, send, "messages", {"text": "Shall the courier call first?"})
    desk(client, send, "resume")
    send("yes")
    assert sandbox.writes == []


def test_handing_back_a_finished_case_keeps_it_finished(client, chat, sandbox, sessions):
    send = proposed(chat)
    send("yes")
    desk(client, send, "takeover")
    assert desk(client, send, "resume").json()["status"] == "resolved"
    with sessions() as db:
        worker.follow_up(db, now() + timedelta(days=1))
    send("cancel")
    send("yes")
    assert sandbox.writes == ["reattempt"]


def test_repeating_an_earlier_action_is_a_new_write(client, chat, sandbox):
    send = chat()
    for day in ("2026-12-22", "2026-12-23", "2026-12-22"):
        desk(client, send, "takeover")
        desk(client, send, "action", {"kind": "reattempt", "date": day, "slot": "morning"})
    assert len(set(sandbox.keys)) == 3


@pytest.mark.parametrize(
    ("reason", "text"),
    [
        ("CUSTOMER_NOT_REACHABLE", "Flat 12B, Rose Villa, Sector 9, Noida"),
        ("CUSTOMER_NOT_REACHABLE", "H no 4 Gandhi Nagar"),
    ],
)
def test_addresses_never_reach_a_model(chat, monkeypatch, reason, text):
    seen = []
    monkeypatch.setattr(
        assistant, "providers", lambda: [("fake", lambda _, safe: seen.append(safe))]
    )
    chat(reason=reason)(text)
    assert seen == []


@pytest.mark.parametrize("phone", ["987.654.3210", "(987) 654-3210", "98765 43210"])
def test_phone_numbers_are_redacted_whole(phone):
    assert assistant.redact(f"call {phone} now") in ("call # now", "call (# now")


def test_a_reply_earns_a_fresh_reminder(chat, sessions):
    send = chat()

    def later(minutes):
        with sessions() as db:
            worker.follow_up(db, now() + timedelta(minutes=minutes))
            return db.get(Case, send.id).status

    later(61)
    send("tomorrow")
    assert later(200) == "awaiting_customer"


def test_operators_get_no_customer_link(client, chat):
    send = chat()
    path = f"/api/ops/cases/{send.id}"
    assert client.get(path, headers=bearer("ops@test.in")).json()["chat_token"] is None
    assert client.get(path, headers=AUTH).json()["chat_token"]


@pytest.mark.parametrize("write", [False, True])
def test_a_hanging_tms_is_given_up_on(sandbox, monkeypatch, write):
    spent = [0.0]
    monkeypatch.setattr(tms, "clock", lambda: spent[0])

    def hang(request):
        spent[0] += 8
        raise httpx.ReadTimeout("hang", request=request)

    client = tms.TMS("key", httpx.Client(transport=httpx.MockTransport(hang)))
    with pytest.raises(tms.TMSUnavailable):
        if write:
            client.write("rto", "AWB1", {"reason": "x"}, "k")
        else:
            client.shipment("AWB1")
    assert spent[0] <= 32
