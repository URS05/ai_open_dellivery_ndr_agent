import base64
import hashlib
import hmac
import json
from datetime import timedelta
from urllib.parse import parse_qs, urlencode

import httpx
import pytest
from pydantic import SecretStr
from sqlalchemy import select

from app import channels, worker
from app.config import get_settings
from app.db import Case, now

URL = "https://ndr.example.in"


@pytest.fixture
def twilio(monkeypatch):
    sent = []

    def handle(request):
        sent.append((request.url.path.rsplit("/", 1)[-1], parse_qs(request.content.decode())))
        return httpx.Response(201, json={"sid": f"SM{len(sent)}"})

    for name, value in {
        "twilio_account_sid": "AC1",
        "twilio_auth_token": SecretStr("tok"),
        "twilio_from": "whatsapp:+14155550000",
        "public_url": URL,
    }.items():
        monkeypatch.setattr(get_settings(), name, value)
    monkeypatch.setattr(channels, "http", httpx.Client(transport=httpx.MockTransport(handle)))
    return sent


def deliver(sessions):
    with sessions() as db:
        worker.deliver(db)


def inbound(client, text, sid="SM100", signature=None):
    form = {"From": "whatsapp:+919000000001", "Body": text, "MessageSid": sid}
    signed = f"{URL}/api/channels/twilio" + "".join(k + form[k] for k in sorted(form))
    valid = base64.b64encode(hmac.new(b"tok", signed.encode(), hashlib.sha1).digest()).decode()
    return client.post(
        "/api/channels/twilio",
        content=urlencode(form),
        headers={
            "Content-Type": "application/x-www-form-urlencoded",
            "X-Twilio-Signature": signature or valid,
        },
    )


def test_messages_are_sent_once_to_the_customer(chat, sessions, twilio):
    chat()
    deliver(sessions)
    deliver(sessions)
    assert len(twilio) == 1
    assert twilio[0][1]["To"] == ["whatsapp:+919000000001"]


def test_replies_from_the_phone_drive_the_same_rules(chat, client, sessions, twilio, sandbox):
    chat()
    assert inbound(client, "tomorrow evening").status_code == 200
    inbound(client, "tomorrow evening")
    inbound(client, "yes", "SM101")
    assert sandbox.writes == ["reattempt"]
    deliver(sessions)
    assert len(twilio) == 3


def test_a_forged_reply_is_refused(chat, client, twilio, sandbox):
    chat()
    assert inbound(client, "STOP", signature="forged").status_code == 403
    assert sandbox.writes == []


def test_after_stop_only_the_confirmation_is_sent(chat, sessions, twilio):
    send = chat()
    deliver(sessions)
    send("STOP")
    deliver(sessions)
    with sessions() as db:
        worker.follow_up(db, now() + timedelta(minutes=61))
    deliver(sessions)
    assert len(twilio) == 2
    assert "will not get any more" in twilio[-1][1]["Body"][0]


def test_nothing_is_sent_without_a_channel(chat, sessions):
    chat()
    deliver(sessions)


@pytest.mark.parametrize(("consent", "hour", "calls"), [(True, 6, 1), (False, 6, 0), (True, 17, 0)])
def test_one_daytime_call_after_silence_only_with_consent(
    chat, sessions, twilio, monkeypatch, tmp_path, consent, hour, calls
):
    path = tmp_path / "brands.json"
    path.write_text(json.dumps({"Plum": {"voice": consent}}))
    monkeypatch.setattr(get_settings(), "brand_policy_file", str(path))
    monkeypatch.setattr(get_settings(), "voice_enabled", True)
    send = chat()
    start = (now() + timedelta(days=1)).replace(hour=hour, minute=0)
    for hours in (0, 3, 6):
        with sessions() as db:
            worker.follow_up(db, start + timedelta(hours=hours))
    assert [kind for kind, _ in twilio].count("Calls.json") == calls
    with sessions() as db:
        assert db.scalar(select(Case.status).where(Case.id == send.id)) == "human_review"
