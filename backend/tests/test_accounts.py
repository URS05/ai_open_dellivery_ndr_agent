from datetime import timedelta

from sqlalchemy import select

from app import worker
from app.db import Case, Message, now
from app.security import issue
from tests.conftest import AUTH, bearer

PASSWORD = "correct-horse-battery"


def login(client, email="admin@test.in", password=PASSWORD):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def test_login_gives_a_token_that_opens_the_desk(client):
    token = login(client).json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/ops/me", headers=headers).json()["role"] == "admin"


def test_wrong_password_and_unknown_user_look_the_same(client):
    wrong = login(client, password="nope-nope-nope")
    unknown = login(client, email="who@test.in")
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()


def test_repeated_failed_logins_are_slowed(client):
    codes = [login(client, "ops@test.in", "wrong-password-x").status_code for _ in range(7)]
    assert codes[-1] == 429


def test_only_admins_manage_people(client):
    new = {"email": "new@test.in", "name": "New", "password": PASSWORD, "role": "operator"}
    assert client.post("/api/ops/users", json=new, headers=bearer("ops@test.in")).status_code == 403
    assert client.post("/api/ops/users", json=new, headers=AUTH).status_code == 200
    assert login(client, "new@test.in").status_code == 200
    client.post("/api/ops/users/new@test.in/disable", headers=AUTH)
    assert login(client, "new@test.in").status_code == 401
    assert client.get("/api/ops/me", headers=bearer("new@test.in")).status_code == 401


def test_adding_a_taken_email_keeps_the_existing_account(client):
    taken = {"email": "Admin@test.in", "name": "Other", "password": "x" * 12, "role": "operator"}
    assert client.post("/api/ops/users", json=taken, headers=AUTH).status_code == 409
    assert login(client).status_code == 200
    assert client.get("/api/ops/me", headers=AUTH).json()["role"] == "admin"


def test_history_names_the_person_and_cases_are_assigned(client, chat):
    send = chat()
    client.post(f"/api/ops/cases/{send.id}/takeover", headers=bearer("ops@test.in"))
    case = client.get(f"/api/ops/cases/{send.id}", headers=AUTH).json()
    assert case["assignee"] == "ops@test.in"
    assert case["timeline"][-1]["actor"] == "Omar Operator"


def test_an_operator_cannot_grab_a_colleagues_case(client, chat):
    send = chat()
    client.post(f"/api/ops/cases/{send.id}/takeover", headers=AUTH)
    path = f"/api/ops/cases/{send.id}"
    assert client.post(f"{path}/takeover", headers=bearer("ops@test.in")).status_code == 403
    body = {"email": "ops@test.in"}
    assert (
        client.post(f"{path}/assign", json=body, headers=AUTH).json()["assignee"] == body["email"]
    )


def test_chat_links_are_signed_and_expire(client, chat, monkeypatch):
    send = chat()
    assert client.get(f"/api/chat/{send.id}").status_code == 404
    assert client.get(f"/api/chat/{send.token}").status_code == 200


def test_an_old_chat_link_is_refused(client, chat, monkeypatch):
    send = chat()
    later = __import__("time").time() + 8 * 86400
    monkeypatch.setattr("time.time", lambda: later)
    assert client.get(f"/api/chat/{send.token}").status_code == 404


def test_the_desk_hands_out_a_working_chat_link(client, chat):
    send = chat()
    token = client.get(f"/api/ops/cases/{send.id}", headers=AUTH).json()["chat_token"]
    assert client.get(f"/api/chat/{token}").status_code == 200
    assert issue({"c": send.id}) != send.id


def test_a_chat_cannot_be_flooded(chat, client):
    send = chat()
    path = f"/api/chat/{send.token}/messages"
    codes = [client.post(path, json={"text": "hi"}).status_code for _ in range(25)]
    assert codes[-1] == 429


def test_old_conversations_are_erased(chat, sessions):
    send = chat()
    send("STOP")
    with sessions() as db:
        worker.purge(db, now() + timedelta(days=91))
        assert db.scalars(select(Message)).all() == []
        assert db.get(Case, send.id).tms_api_key == ""
