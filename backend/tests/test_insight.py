from datetime import timedelta

from app import worker
from app.config import get_settings
from app.db import Case, now

AUTH = {"Authorization": "Bearer desk-token-for-tests"}


def detail(client, send):
    return client.get(f"/api/ops/cases/{send.id}", headers=AUTH).json()


def numbers(client):
    return client.get("/api/ops/metrics", headers=AUTH).json()


def kinds(client, send):
    return [event["kind"] for event in detail(client, send)["timeline"]]


def test_timeline_records_each_step(client, chat):
    send = chat()
    send("tomorrow evening")
    send("yes")
    assert kinds(client, send) == ["opened", "proposed_reattempt", "written_reattempt"]


def test_timeline_records_desk_and_silence_steps(client, chat, sessions):
    send = chat()
    for minutes in (61, 200):
        with sessions() as db:
            worker.follow_up(db, now() + timedelta(minutes=minutes))
    client.post(f"/api/ops/cases/{send.id}/takeover", headers=AUTH)
    client.post(f"/api/ops/cases/{send.id}/close", headers=AUTH)
    assert kinds(client, send) == [
        "opened",
        "reminded",
        "handed_to_desk",
        "taken_over",
        "closed_by_desk",
    ]


def test_closing_needs_takeover_first(client, chat):
    send = chat()
    path = f"/api/ops/cases/{send.id}/close"
    assert client.post(path, headers=AUTH).status_code == 409
    client.post(f"/api/ops/cases/{send.id}/takeover", headers=AUTH)
    assert client.post(path, headers=AUTH).json()["lane"] == "closed"


def test_delivery_turns_a_booking_into_a_rescue(client, chat, sandbox, sessions, make_tms):
    send = chat()
    send("tomorrow evening")
    send("yes")
    assert numbers(client)["rescued"] == 0
    sandbox.shipments["AWB1"]["status"] = "DELIVERED"
    for _ in range(2):
        with sessions() as db:
            worker.check_deliveries(db, make_tms)
    assert numbers(client)["rescued"] == 1
    assert kinds(client, send).count("delivered") == 1


def test_numbers_cover_speed_and_cost(client, chat, sessions, monkeypatch):
    send = chat()
    with sessions() as db:
        case = db.get(Case, send.id)
        case.attempted_at = now() - timedelta(minutes=10)
        case.created_at = now() - timedelta(minutes=10)
        case.model_reads = 3
        db.commit()
    send("tomorrow evening")
    send("yes")
    monkeypatch.setattr(get_settings(), "model_read_cost_inr", 0.5)
    result = numbers(client)
    assert result["contacted_in_30_min"] == 1
    assert result["median_resolve_minutes"] >= 10
    assert result["model_cost_per_booking_inr"] == 1.5


def test_no_bookings_means_no_cost_figure(client, chat):
    chat()
    result = numbers(client)
    assert result["model_cost_per_booking_inr"] is None
    assert result["median_resolve_minutes"] is None
