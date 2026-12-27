from app.domain import BOOKED, DESK, FINISHED, WAITING, Lane, Status, lane_of
from tests.conftest import AUTH


def test_every_status_belongs_to_exactly_one_group():
    groups = [*WAITING, *DESK, *FINISHED]
    assert sorted(groups) == sorted(Status)


def test_lanes_follow_from_status_and_outcome():
    assert lane_of(Status.HUMAN_REVIEW, None) == Lane.NEEDS_YOU
    assert lane_of(Status.AWAITING_CONFIRMATION, None) == Lane.TALKING
    assert all(lane_of(Status.RESOLVED, outcome) == Lane.BOOKED for outcome in BOOKED)
    assert lane_of(Status.RESOLVED, "rto") == Lane.CLOSED


def test_the_list_previews_the_latest_message_of_each_parcel(client, chat):
    send = chat()
    send("tomorrow evening")
    chat("AWB2", phone="9000000002")
    rows = {row["id"]: row for row in client.get("/api/ops/cases", headers=AUTH).json()}
    assert "Should I book it?" in rows[send.id]["preview"]
    assert rows[send.id]["last_at"] >= rows[send.id]["opened_at"]
    assert all(row["preview"] for row in rows.values())
