import json

import httpx
import pytest
from pydantic import SecretStr

from app import assistant

NVIDIA, GEMINI, CLOUDFLARE = (
    "integrate.api.nvidia.com",
    "generativelanguage.googleapis.com",
    "api.cloudflare.com",
)


class Models:
    def __init__(self):
        self.calls = []
        self.bodies = []
        self.broken = {}
        self.answer = {"intent": "unclear", "day_offset": None, "slot": None}

    def handle(self, request):
        host = request.url.host
        self.calls.append(host)
        self.bodies.append(request.content.decode())
        if host in self.broken:
            status, text = self.broken[host]
        else:
            status, text = 200, json.dumps(self.answer)
        if host == GEMINI:
            payload = {"candidates": [{"content": {"parts": [{"text": text}]}}]}
        else:
            payload = {"choices": [{"message": {"content": text}}]}
        return httpx.Response(status, json=payload)


@pytest.fixture
def model(monkeypatch):
    models = Models()
    client = httpx.Client(transport=httpx.MockTransport(models.handle))
    monkeypatch.setattr(assistant, "http", client)
    for name in ("nvidia_api_key", "gemini_api_key", "cloudflare_api_token"):
        monkeypatch.setattr(assistant.get_settings(), name, SecretStr("key"))
    monkeypatch.setattr(assistant.get_settings(), "cloudflare_account_id", "account")
    return models


def test_model_fills_in_what_the_rules_miss(chat, model):
    model.answer.update(intent="schedule", day_offset=1, slot="evening")
    assert "22-12-2026" in chat()("after office hours, the next one")[0]
    assert model.calls == [NVIDIA]


@pytest.mark.parametrize(
    ("broken", "calls"),
    [
        ({NVIDIA: (503, "")}, [NVIDIA, GEMINI]),
        ({NVIDIA: (200, "no idea")}, [NVIDIA, GEMINI]),
        ({NVIDIA: (429, ""), GEMINI: (503, "")}, [NVIDIA, GEMINI, GEMINI, CLOUDFLARE]),
    ],
)
def test_next_model_is_tried_when_one_fails(chat, model, broken, calls):
    model.broken = broken
    model.answer.update(intent="schedule", day_offset=1, slot="evening")
    assert "22-12-2026" in chat()("after office hours, the next one")[0]
    assert model.calls == calls


def test_json_wrapped_in_prose_is_still_read(chat, model):
    wrapped = 'Sure:\n```json\n{"intent": "schedule", "day_offset": 1, "slot": "evening"}\n```'
    model.broken = {NVIDIA: (200, wrapped)}
    assert "22-12-2026" in chat()("after office hours, the next one")[0]
    assert model.calls == [NVIDIA]


def test_unconfigured_models_are_skipped(chat, model, monkeypatch):
    monkeypatch.setattr(assistant.get_settings(), "nvidia_api_key", None)
    monkeypatch.setattr(assistant.get_settings(), "cloudflare_account_id", "")
    model.broken = {GEMINI: (503, "")}
    assert "did not understand" in chat()("hmm whatever you feel")[0]
    assert model.calls == [GEMINI, GEMINI]


def test_model_is_not_asked_when_the_rules_understand(chat, model):
    chat()("tomorrow evening")
    assert model.calls == []


def test_model_can_never_confirm_a_write(chat, model, sandbox):
    send = chat()
    send("tomorrow evening")
    model.answer.update(intent="yes")
    send("hmm whatever you feel")
    assert sandbox.writes == []


def test_long_numbers_are_redacted(chat, model):
    chat()("ring 98765 43210 or 9876543210 whenever")
    assert model.bodies
    assert not any(part in model.bodies[0] for part in ("98765", "43210", "9876543210"))


def test_address_conversations_never_reach_a_model(chat, model):
    chat(reason="ADDRESS_ISSUE")("the blue gate opposite the temple somewhere")
    assert model.calls == []
