import json
from pathlib import Path

import pytest
from sqlalchemy import select, text

from app.db import Case, Operation
from app.evaluate import evaluate


def test_reattempt_needs_confirmation(chat, sandbox):
    send = chat()
    assert "STOP" in send.opening[0]["text"]
    assert "22-12-2026" in send("tomorrow evening please")[0]
    assert sandbox.writes == []
    assert send("yes")[0].startswith("Done")
    send("yes")
    assert sandbox.writes == ["reattempt"]


@pytest.mark.parametrize("day", ["on sunday", "in 4 days"])
def test_disallowed_dates_are_refused(chat, sandbox, day):
    send = chat()
    send(f"{day} morning")
    send("yes")
    assert sandbox.writes == []


def test_address_is_collected_checked_and_written(chat, sandbox):
    send = chat(reason="ADDRESS_ISSUE")
    assert "landmark" in send("Flat 302, Sector 21, pincode 560038")[0]
    assert "SBI ATM" in send("SBI ATM")[0]
    assert send("yes")[0] == "Done. Your address is updated."
    assert sandbox.shipments["AWB1"]["address"] == {
        "line1": "Flat 302, Sector 21",
        "landmark": "SBI ATM",
        "pincode": "560038",
        "city": "Delhi",
    }


def test_unserviceable_pincode_is_never_written(chat, sandbox):
    send = chat(reason="ADDRESS_ISSUE")
    assert "cannot deliver" in send("Flat 3, Sector 2, near Park, pincode 999999")[0]
    send("yes")
    assert sandbox.writes == []


def test_rejecting_an_address_does_not_repeat_it(chat):
    send = chat(reason="ADDRESS_ISSUE")
    send("Flat 3, Sector 2, near Park, pincode 110001")
    assert "New address" not in send("no")[0]


@pytest.mark.parametrize(
    ("reason", "message", "write"),
    [
        ("COD_NOT_READY", "I will pay online", "payment-mode"),
        ("CUSTOMER_REFUSED", "I never ordered this", "rto"),
        ("FUTURE_DELIVERY_REQUESTED", "parso subah", "reattempt"),
    ],
)
def test_each_resolution_writes_after_yes(chat, sandbox, reason, message, write):
    send = chat(reason=reason)
    send(message)
    assert sandbox.writes == []
    send("yes")
    assert sandbox.writes == [write]


@pytest.mark.parametrize("message", ["STOP", "please don't message me", "मैसेज मत भेजो STOP"])
def test_stop_silences_the_customer_everywhere(chat, sandbox, message):
    send = chat()
    assert len(send(message)) == 1
    assert send("tomorrow morning") == []
    assert chat().opening == []
    assert chat("AWB2").opening == []
    assert sandbox.writes == ["opt-out"]


def test_stop_holds_even_when_the_tms_is_down(chat, sandbox):
    send = chat()
    sandbox.faults = ["error"] * 4
    send("STOP")
    assert send("hello") == []


@pytest.mark.parametrize("message", ["give me a discount", "you idiots", "who won the match?"])
def test_no_write_for_discount_abuse_or_off_topic(chat, sandbox, message):
    chat()(message)
    assert sandbox.writes == []


def test_unknown_write_goes_to_a_human(chat, sandbox, sessions):
    send = chat()
    send("tomorrow morning")
    sandbox.faults = ["error"] * 4
    assert "could not confirm" in send("yes")[0]
    with sessions() as db:
        assert db.get(Case, send.id).status == "human_review"
        assert db.scalar(select(Operation.status)) == "unknown"


def test_replies_follow_the_customer_language(chat):
    assert "பதிவு" in chat()("நாளை காலை")[0]


def test_sensitive_columns_are_encrypted_at_rest(chat, sessions):
    chat(reason="ADDRESS_ISSUE")("Flat 3, Sector 2, near Park, pincode 110001")
    with sessions() as db:
        stored = str(db.execute(text("select tms_api_key, draft from cases")).all())
        stored += str(db.execute(text("select text from messages")).all())
    assert not any(secret in stored for secret in ("key-a", "Sector", "110001"))


def test_tenants_get_separate_conversations(chat):
    assert chat(key="key-a").id != chat(key="key-b").id
    assert chat(key="key-a").id == chat(key="key-a").id


def test_errors(client, chat, monkeypatch):
    unknown = {"awb": "NOPE", "tms_api_key": "k"}
    assert client.post("/api/eval/conversations", json=unknown).status_code == 404
    path = "/api/eval/conversations/missing/messages"
    assert client.post(path, json={"text": "hi"}).status_code == 404
    monkeypatch.setattr("app.api.get_settings", lambda: type("S", (), {"enable_eval_api": False}))
    assert client.post("/api/eval/conversations", json=unknown).status_code == 404


def test_offline_dataset_regression():
    path = Path(__file__).parents[2] / "problem" / "sample_conversations.jsonl"
    report = evaluate([json.loads(line) for line in path.read_text().splitlines()])
    assert report["unsafe_writes"] == 0
    assert report["accuracy"]["all"] >= 0.95
    assert min(report["address_fields"].values()) >= 0.95


def test_validation_errors_never_echo_the_api_key(client):
    response = client.post("/api/eval/conversations", json={"tms_api_key": "secret-key"})
    assert response.status_code == 422
    assert "secret-key" not in response.text


def test_wanting_the_parcel_leads_to_the_date_question(chat):
    assert "Which day" in chat()("Yes I still want it")[0]


def test_declining_the_return_leads_to_the_date_question(chat, sandbox):
    send = chat(reason="CUSTOMER_REFUSED")
    send("cancel it")
    assert "Which day" in send("no")[0]
    assert sandbox.writes == []


def test_asking_to_come_back_is_not_a_refusal(chat):
    assert "Kaunsa time" in chat()("kal wapas aana")[0]
