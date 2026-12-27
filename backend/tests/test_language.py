from datetime import date

import pytest

from app.language import read

TODAY = date(2026, 12, 28)
AUTH = {"Authorization": "Bearer desk-token-for-tests"}


@pytest.mark.parametrize(
    "text",
    [
        "do you deliver on sunday?",
        "I can do tomorrow evening",
        "My main door is closed, come later",
        "please pe attention to the gate",
    ],
)
def test_plain_english_is_not_taken_for_hinglish(text):
    assert read(text, TODAY).language == "en"


@pytest.mark.parametrize("text", ["kal shaam ko aana", "mujhe nahi chahiye", "Haan sahi hai"])
def test_hinglish_is_still_recognised(text):
    assert read(text, TODAY).language == "hinglish"


@pytest.mark.parametrize("text", ["do not cancel it", "please don't return it", "cancel mat karo"])
def test_a_negated_cancel_is_not_a_refusal(text):
    assert "refusal" not in read(text, TODAY).intents


@pytest.mark.parametrize(
    ("text", "language"),
    [("english please", "en"), ("can we talk in Hindi", "hi"), ("tamil la pesunga", "ta")],
)
def test_asking_for_a_language_is_understood(text, language):
    assert read(text, TODAY).wants == language


def test_typing_a_language_request_switches_and_repeats_the_question(chat):
    send = chat()
    send("kal shaam")
    reply = send("english please")[0]
    assert "Should I book it" in reply
    assert "Reply yes or no" in send("kal subah")[0]


def test_picking_a_language_sticks(client, chat):
    send = chat()
    path = f"/api/chat/{send.id}/language"
    view = client.post(path, json={"language": "ta"}).json()
    assert view["language"] == "ta"
    assert "STOP" in view["messages"][-1]["text"]
    assert view["suggestions"][0] == "நாளை காலை"
    assert "பதிவு" in send("I can do tomorrow evening")[0]


def test_only_supported_languages_can_be_picked(client, chat):
    send = chat()
    response = client.post(f"/api/chat/{send.id}/language", json={"language": "fr"})
    assert response.status_code == 422


@pytest.mark.parametrize("state", ["stopped", "takeover"])
def test_switching_language_sends_nothing_when_the_agent_is_silent(client, chat, state):
    send = chat()
    if state == "stopped":
        send("STOP")
    else:
        client.post(f"/api/ops/cases/{send.id}/takeover", headers=AUTH)
    before = client.get(f"/api/chat/{send.id}").json()["messages"]
    after = client.post(f"/api/chat/{send.id}/language", json={"language": "hi"}).json()
    assert after["messages"] == before


def test_picking_the_same_language_does_not_repeat_the_question(client, chat):
    send = chat()
    path = f"/api/chat/{send.id}/language"
    first = client.post(path, json={"language": "hi"}).json()["messages"]
    again = client.post(path, json={"language": "hi"}).json()["messages"]
    assert again == first


@pytest.mark.parametrize(
    "ending",
    ["pin 411021", "pincode 41102", "PIN: 4110211", "पिनकोड 80001", "பின்கோடு 64101", "40002"],
)
def test_pincode_text_never_ends_up_in_the_street_line(ending):
    reading = read(f"Address galat hai. House 14, 2nd Cross, Kamaraj Nagar, {ending}", TODAY)
    assert reading.line1 == "House 14, 2nd Cross, Kamaraj Nagar"


def test_a_street_name_containing_pin_is_kept():
    assert read("Flat 2, Pine Road, pin 560038", TODAY).line1 == "Flat 2, Pine Road"
