import pytest

from app.tms import RateLimiter, TMSUnavailable

BODY = {"date": "2026-12-22", "slot": "morning"}


@pytest.mark.parametrize(
    ("faults", "posts"),
    [(["lost"], 1), (["error"], 2), (["throttle"], 2), (["error", "lost"], 2)],
)
def test_write_applies_exactly_once_with_one_key(sandbox, make_tms, faults, posts):
    sandbox.add()
    sandbox.faults = list(faults)
    make_tms("k").write("reattempt", "AWB1", BODY, "key-1")
    assert sandbox.writes == ["reattempt"]
    assert sandbox.keys == ["key-1"] * posts


def test_resume_does_not_repeat_an_applied_write(sandbox, make_tms):
    sandbox.add()
    make_tms("k").write("reattempt", "AWB1", BODY, "key-1")
    make_tms("k").write("reattempt", "AWB1", BODY, "key-1", resume=True)
    assert sandbox.writes == ["reattempt"]


def test_retry_after_is_respected(sandbox, make_tms, waits):
    sandbox.add()
    sandbox.faults = ["throttle"]
    make_tms("k").write("reattempt", "AWB1", BODY, "key-1")
    assert waits == [7]


def test_persistent_failure_is_reported_as_unknown(sandbox, make_tms):
    sandbox.add()
    sandbox.faults = ["error"] * 4
    with pytest.raises(TMSUnavailable):
        make_tms("k").write("reattempt", "AWB1", BODY, "key-1")
    assert sandbox.writes == []


def test_rate_limiter_waits_when_the_window_is_full(monkeypatch):
    clock = [0.0]
    monkeypatch.setattr("app.tms.time.monotonic", lambda: clock[0])
    monkeypatch.setattr("app.tms.sleep", lambda s: clock.__setitem__(0, clock[0] + s))
    limiter = RateLimiter()
    for _ in range(3):
        limiter.wait("k", 2)
    assert clock[0] == 60
