import json

import pytest
from pydantic import SecretStr, ValidationError
from sqlalchemy import select

from app import brands, worker
from app.config import get_settings
from app.db import Case, SharedLimiter
from tests.conftest import AUTH, bearer


@pytest.fixture
def setting(monkeypatch):
    return lambda name, value: monkeypatch.setattr(get_settings(), name, value)


def test_the_rate_limit_is_shared_between_processes(sessions):
    first, second = SharedLimiter(sessions), SharedLimiter(sessions)
    assert first.delay("key", 2) == 0
    assert second.delay("key", 2) == 0
    assert first.delay("key", 2) > 0


def test_a_webhook_opens_the_case_at_once(client, sandbox, sessions, setting):
    setting("webhook_secret", SecretStr("hook"))
    setting("tms_api_key", SecretStr("key-a"))
    sandbox.add()
    assert client.post("/api/tms/webhook/wrong", json={"awb": "AWB1"}).status_code == 404
    for _ in range(2):
        body = {"event": "ndr.created", "data": {"awb": "AWB1"}}
        assert client.post("/api/tms/webhook/hook", json=body).status_code == 200
    with sessions() as db:
        assert len(db.scalars(select(Case)).all()) == 1


def test_polling_resumes_from_the_page_it_reached(sandbox, sessions, make_tms):
    for number in range(5):
        sandbox.add(f"AWB{number}", phone=f"900000000{number}")
    sandbox.broken_page = 2
    with sessions() as db, pytest.raises(Exception, match="TMS"):
        worker.ingest(db, make_tms, "key-a")
    sandbox.broken_page = None
    sandbox.pages.clear()
    with sessions() as db:
        worker.ingest(db, make_tms, "key-a")
        assert len(db.scalars(select(Case)).all()) == 5
    assert sandbox.pages == [2, 3]


def test_a_supervisor_can_run_a_permitted_action(client, chat, sandbox):
    send = chat()
    path = f"/api/ops/cases/{send.id}"
    body = {"kind": "reattempt", "date": "2026-12-22", "slot": "morning"}
    client.post(f"{path}/takeover", headers=AUTH)
    done = client.post(f"{path}/action", json=body, headers=AUTH).json()
    assert done["change"]["state"] == "written"
    assert done["timeline"][-1]["actor"] == "Asha Admin"
    assert sandbox.writes == ["reattempt"]


@pytest.mark.parametrize(
    "body",
    [
        {"kind": "reattempt", "date": "2026-12-27", "slot": "morning"},
        {"kind": "address", "line1": "1 Road", "landmark": "Park", "pincode": "999999"},
    ],
)
def test_desk_actions_obey_the_same_rules(client, chat, sandbox, body):
    send = chat()
    client.post(f"/api/ops/cases/{send.id}/takeover", headers=AUTH)
    path = f"/api/ops/cases/{send.id}/action"
    assert client.post(path, json=body, headers=AUTH).status_code == 422
    assert sandbox.writes == []


def test_operators_cannot_run_actions(client, chat):
    send = chat()
    path = f"/api/ops/cases/{send.id}/action"
    body = {"kind": "rto"}
    assert client.post(path, json=body, headers=bearer("ops@test.in")).status_code == 403


def test_a_brand_can_word_its_own_greeting(chat, tmp_path, setting):
    path = tmp_path / "brands.json"
    greeting = "Plum here. When should we bring your parcel? Reply STOP to stop."
    rules = {"Plum": {"messages": {"en": {"open_CUSTOMER_NOT_REACHABLE": greeting}}}}
    path.write_text(json.dumps(rules))
    setting("brand_policy_file", str(path))
    assert chat().opening[0]["text"] == greeting


@pytest.mark.parametrize(
    "messages",
    [
        {"en": {"open_CUSTOMER_REFUSED": "Take a discount. Reply STOP to stop."}},
        {"en": {"open_CUSTOMER_REFUSED": "No way to opt out here."}},
        {"en": {"done_rto": "Changed. Reply STOP to stop."}},
    ],
)
def test_brand_wording_cannot_break_the_rules(tmp_path, setting, messages):
    path = tmp_path / "brands.json"
    path.write_text(json.dumps({"Plum": {"messages": messages}}))
    setting("brand_policy_file", str(path))
    with pytest.raises(ValidationError):
        brands.load()


def test_two_openings_are_compared(client, chat, setting):
    setting("ab_openings", True)
    for number in range(12):
        chat(f"AWB{number}", phone=f"90000000{number:02}")
    variants = client.get("/api/ops/analytics", headers=AUTH).json()["variants"]
    assert {v["name"] for v in variants} == {"A", "B"}
    assert sum(v["total"] for v in variants) == 12


def test_analytics_break_down_the_work(client, chat):
    send = chat()
    send("tomorrow evening")
    send("yes")
    chat("AWB2", phone="9000000002", reason="COD_NOT_READY")
    data = client.get("/api/ops/analytics?days=7", headers=AUTH).json()
    assert data["funnel"] == {"opened": 2, "replied": 1, "booked": 1, "delivered": 0}
    assert len(data["daily"]) == 7
    assert data["daily"][-1]["opened"] == 2
    assert {row["name"] for row in data["reasons"]} == {"CUSTOMER_NOT_REACHABLE", "COD_NOT_READY"}


def test_message_cost_is_part_of_the_cost_of_a_booking(client, chat, setting):
    setting("message_cost_inr", 0.5)
    send = chat()
    send("tomorrow evening")
    send("yes")
    metrics = client.get("/api/ops/metrics", headers=AUTH).json()
    assert metrics["cost_per_booking_inr"] == 1.5


def test_system_health_shows_what_needs_attention(client, chat, sandbox):
    send = chat()
    send("tomorrow evening")
    sandbox.faults = ["error"] * 4
    send("yes")
    data = client.get("/api/ops/health", headers=AUTH).json()
    assert data["unknown_writes"] == 1
    assert data["channel"] == "web"
