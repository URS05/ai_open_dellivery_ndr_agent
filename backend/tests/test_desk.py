from datetime import date

import pytest

from app.config import get_settings
from app.conversation import REPLIES
from app.language import read

AUTH = {"Authorization": "Bearer desk-token-for-tests"}


def case_of(client, send):
    return client.get(f"/api/ops/cases/{send.id}", headers=AUTH).json()


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer wrong"}])
def test_desk_needs_the_token(client, headers):
    assert client.get("/api/ops/cases", headers=headers).status_code == 401


def test_desk_is_off_without_a_token(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "ops_token", None)
    assert client.get("/api/ops/cases", headers=AUTH).status_code == 404


def test_board_lists_cases_without_personal_data(client, chat):
    chat()("tomorrow evening")
    response = client.get("/api/ops/cases", headers=AUTH)
    assert response.json()[0]["lane"] == "talking"
    assert not any(secret in response.text for secret in ("9000000001", "key-a", "Old Road"))


def test_case_shows_the_change_before_and_after_yes(client, chat):
    send = chat()
    send("tomorrow evening")
    assert case_of(client, send)["change"] == {
        "kind": "reattempt",
        "details": {"date": "2026-12-22", "slot": "evening"},
        "state": "awaiting_yes",
    }
    send("yes")
    case = case_of(client, send)
    assert case["change"]["state"] == "written"
    assert case["lane"] == "booked"
    assert [m["direction"] for m in case["messages"]][:2] == ["outbound", "inbound"]


def test_takeover_silences_the_agent_until_resumed(client, chat, sandbox):
    send = chat()
    assert client.post(f"/api/ops/cases/{send.id}/takeover", headers=AUTH).status_code == 200
    assert send("tomorrow evening") == []
    body = {"text": "This is the desk, how can I help?"}
    assert client.post(f"/api/ops/cases/{send.id}/messages", json=body, headers=AUTH).is_success
    assert case_of(client, send)["messages"][-1]["text"] == body["text"]
    client.post(f"/api/ops/cases/{send.id}/resume", headers=AUTH)
    assert send("tomorrow evening") != []
    assert sandbox.writes == []


def test_stop_still_works_during_takeover(client, chat, sandbox):
    send = chat()
    client.post(f"/api/ops/cases/{send.id}/takeover", headers=AUTH)
    send("STOP")
    assert sandbox.writes == ["opt-out"]
    body = {"text": "hello"}
    response = client.post(f"/api/ops/cases/{send.id}/messages", json=body, headers=AUTH)
    assert response.status_code == 409


def test_desk_cannot_message_without_taking_over(client, chat):
    send = chat()
    path = f"/api/ops/cases/{send.id}/messages"
    assert client.post(path, json={"text": "hi"}, headers=AUTH).status_code == 409


def test_metrics_count_cases_not_promises(client, chat):
    send = chat()
    send("tomorrow evening")
    send("yes")
    chat("AWB2", phone="9000000002")
    assert client.get("/api/ops/metrics", headers=AUTH).json() == {
        "total": 2,
        "replied": 1,
        "booked": 1,
        "needs_desk": 0,
        "rescued": 0,
        "contacted_in_30_min": 0,
        "median_resolve_minutes": 0,
        "model_cost_per_booking_inr": 0.0,
    }


def test_customer_chat_needs_no_key_and_leaks_nothing(client, chat):
    send = chat()
    response = client.post(f"/api/chat/{send.id}/messages", json={"text": "kal shaam"})
    assert response.json()["language"] == "hinglish"
    assert response.json()["awb_tail"] == "AWB1"
    assert response.json()["suggestions"] == ["Haan", "Nahi"]
    assert len(client.get(f"/api/chat/{send.id}").json()["messages"]) == 3
    assert "key-a" not in response.text
    assert client.get("/api/chat/unknown").status_code == 404


@pytest.mark.parametrize("language", list(REPLIES))
def test_every_quick_reply_is_understood(language):
    for chips in REPLIES[language]["chips"].values():
        for chip in chips:
            reading = read(chip, date(2026, 12, 21))
            assert reading.intents or reading.day, chip


def test_cases_needing_a_person_survive_the_board_limit(client, chat, monkeypatch):
    monkeypatch.setattr("app.desk.BOARD_LIMIT", 1)
    chat()
    urgent = chat("AWB2", phone="9000000002")
    client.post(f"/api/ops/cases/{urgent.id}/takeover", headers=AUTH)
    assert client.get("/api/ops/cases", headers=AUTH).json()[0]["id"] == urgent.id
