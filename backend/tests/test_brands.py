import json

import pytest
from pydantic import ValidationError

from app import brands
from app.config import get_settings


@pytest.fixture
def policy(tmp_path, monkeypatch):
    def write(rules):
        path = tmp_path / "brands.json"
        path.write_text(json.dumps(rules))
        monkeypatch.setattr(get_settings(), "brand_policy_file", str(path))

    return write


def test_a_blocked_action_goes_to_the_desk(chat, sandbox, policy):
    policy({"Plum": {"actions": ["reattempt"]}})
    send = chat(reason="COD_NOT_READY")
    assert "Our team will contact you" in send("I will pay online")[0]
    send("yes")
    assert sandbox.writes == []


def test_other_actions_and_brands_are_unaffected(chat, sandbox, policy):
    policy({"Plum": {"actions": ["reattempt"]}, "boAt": {"actions": []}})
    send = chat()
    send("tomorrow evening")
    send("yes")
    assert sandbox.writes == ["reattempt"]


def test_stop_cannot_be_switched_off(chat, sandbox, policy):
    policy({"Plum": {"actions": []}})
    chat()("STOP")
    assert sandbox.writes == ["opt-out"]


def test_replies_stay_within_the_brand_languages(client, chat, policy):
    policy({"Plum": {"languages": ["en", "hi"]}})
    send = chat()
    assert "Delivery on" in send("நாளை காலை")[0]
    view = client.post(f"/api/chat/{send.token}/language", json={"language": "ta"}).json()
    assert view["language"] == "en"
    assert view["languages"] == ["en", "hi"]


@pytest.mark.parametrize("rules", [{"actions": ["refund"]}, {"languages": []}, {"tone": 1}])
def test_a_bad_policy_is_rejected(policy, rules):
    policy({"Plum": rules})
    with pytest.raises(ValidationError):
        brands.policy("Plum")
