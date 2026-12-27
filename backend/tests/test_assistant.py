import json

import httpx
import pytest
from pydantic import SecretStr

from app import assistant


@pytest.fixture
def model(monkeypatch):
    requests = []
    answer = {"intent": "unclear", "day_offset": None, "slot": None}

    def handle(request):
        requests.append(request.content.decode())
        if answer.get("fail"):
            return httpx.Response(500)
        parts = [{"text": json.dumps(answer)}]
        return httpx.Response(200, json={"candidates": [{"content": {"parts": parts}}]})

    monkeypatch.setattr(assistant, "http", httpx.Client(transport=httpx.MockTransport(handle)))
    monkeypatch.setattr(assistant.get_settings(), "gemini_api_key", SecretStr("g-key"))
    model = type("Model", (), {"requests": requests, "answer": answer})
    return model


def test_model_fills_in_what_the_rules_miss(chat, model):
    model.answer.update(intent="schedule", day_offset=1, slot="evening")
    assert "22-12-2026" in chat()("after office hours, the next one")[0]


def test_model_is_not_asked_when_the_rules_understand(chat, model):
    chat()("tomorrow evening")
    assert model.requests == []


def test_model_can_never_confirm_a_write(chat, model, sandbox):
    send = chat()
    send("tomorrow evening")
    model.answer.update(intent="yes")
    send("hmm whatever you feel")
    assert sandbox.writes == []


def test_long_numbers_are_redacted(chat, model):
    chat()("ring 98765 43210 or 9876543210 whenever")
    assert model.requests
    assert not any(part in model.requests[0] for part in ("98765", "43210", "9876543210"))


def test_address_conversations_never_reach_the_model(chat, model):
    chat(reason="ADDRESS_ISSUE")("the blue gate opposite the temple somewhere")
    assert model.requests == []


def test_model_failure_falls_back_to_the_rules(chat, model):
    model.answer["fail"] = True
    assert "did not understand" in chat()("hmm whatever you feel")[0]


def test_no_key_means_no_call(chat, model, monkeypatch):
    monkeypatch.setattr(assistant.get_settings(), "gemini_api_key", None)
    chat()("hmm whatever you feel")
    assert model.requests == []
