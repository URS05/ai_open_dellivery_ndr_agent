import os

os.environ.update(
    APP_SECRET="test-secret-" + "x" * 32,
    DATABASE_URL="sqlite://",
    ENABLE_EVAL_API="true",
    TMS_REQUESTS_PER_MINUTE="100000",
    GEMINI_API_KEY="",
    NVIDIA_API_KEY="",
    CLOUDFLARE_API_TOKEN="",
    CLOUDFLARE_ACCOUNT_ID="",
    TMS_API_KEY="",
)

import json
from datetime import date

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import conversation, tms, users
from app.api import tms_factory
from app.db import Base, get_db
from app.main import app
from app.security import issue

TODAY = date(2026, 12, 21)


def bearer(email: str) -> dict:
    return {"Authorization": f"Bearer {issue({'u': email})}"}


AUTH = bearer("admin@test.in")


class Sandbox:
    def __init__(self):
        self.faults = []
        self.broken_page = None
        self.pages = []
        self.writes = []
        self.keys = []
        self.shipments = {}
        self.reasons = {}
        self.phones = {}

    def add(self, awb="AWB1", reason="CUSTOMER_NOT_REACHABLE", phone="9000000001"):
        self.reasons[awb] = reason
        self.phones[awb] = phone
        self.shipments[awb] = {
            "awb": awb,
            "status": "NDR",
            "payment_mode": "COD",
            "payment_link": None,
            "next_attempt": None,
            "address": {"line1": "1, Old Road", "city": "Delhi", "pincode": "110001"},
            "opted_out": False,
        }
        return awb

    def apply(self, awb, kind, body):
        shipment = self.shipments[awb]
        self.writes.append(kind)
        if kind == "reattempt":
            shipment["next_attempt"] = {"date": body["date"], "slot": body["slot"]}
        elif kind == "address":
            shipment["address"] = body
        elif kind == "payment-mode":
            shipment.update(payment_mode="PREPAID_PENDING", payment_link="https://pay.example/1")
        elif kind == "rto":
            shipment["status"] = "RTO_CONFIRMED"
        elif kind == "opt-out":
            shipment["opted_out"] = True

    def handle(self, request):
        path = request.url.path.split("/")
        if request.method == "GET":
            if path[2] == "ndr":
                params = request.url.params
                awbs = list(self.shipments)
                if "awb" in params:
                    awbs = [a for a in awbs if a == params["awb"]]
                page, size = int(params.get("page", 1)), 2
                if "awb" not in params:
                    if page == self.broken_page:
                        return httpx.Response(500)
                    self.pages.append(page)
                rows = [self.event(a) for a in awbs[(page - 1) * size : page * size]]
                more = page * size < len(awbs)
                return httpx.Response(
                    200, json={"data": rows, "next_page": page + 1 if more else None}
                )
            if path[2] == "pincodes":
                return httpx.Response(200, json={"valid": True, "serviceable": path[3] != "999999"})
            return httpx.Response(200, json=self.shipments[path[3]])
        self.keys.append(request.headers["Idempotency-Key"])
        fault = self.faults.pop(0) if self.faults else None
        if fault == "error":
            return httpx.Response(500)
        if fault == "throttle":
            return httpx.Response(429, headers={"Retry-After": "7"})
        self.apply(path[3], path[4], json.loads(request.content))
        if fault == "lost":
            raise httpx.ReadTimeout("lost", request=request)
        return httpx.Response(200, json=self.shipments[path[3]])

    def event(self, awb):
        return {
            "ndr_id": f"NDR-{awb}",
            "awb": awb,
            "reason_code": self.reasons[awb],
            "brand": "Plum",
            "attempted_at": "2026-12-01T00:00:00.000Z",
            "cod_amount": 749,
            "customer": {"phone": self.phones[awb], "preferred_language": None},
            "address": self.shipments[awb]["address"],
        }


@pytest.fixture
def waits(monkeypatch):
    recorded = []
    monkeypatch.setattr(tms, "sleep", recorded.append)
    return recorded


@pytest.fixture
def sandbox(waits, monkeypatch):
    monkeypatch.setattr(conversation, "today_ist", lambda: TODAY)
    return Sandbox()


@pytest.fixture
def make_tms(sandbox):
    client = httpx.Client(transport=httpx.MockTransport(sandbox.handle))
    return lambda api_key: tms.TMS(api_key, client)


@pytest.fixture
def sessions():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    return sessionmaker(engine, expire_on_commit=False)


@pytest.fixture
def client(sessions, make_tms):
    def database():
        with sessions() as db:
            yield db

    with sessions() as db:
        users.create(db, "admin@test.in", "Asha Admin", "correct-horse-battery", "admin")
        users.create(db, "ops@test.in", "Omar Operator", "correct-horse-battery", "operator")
    for bucket in users.limiter.calls.values():
        bucket.clear()
    app.dependency_overrides[get_db] = database
    app.dependency_overrides[tms_factory] = lambda: make_tms
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def chat(client, sandbox):
    def start(awb="AWB1", key="key-a", **shipment):
        if awb not in sandbox.shipments:
            sandbox.add(awb, **shipment)
        response = client.post("/api/eval/conversations", json={"awb": awb, "tms_api_key": key})
        conversation_id = response.json()["conversation_id"]

        def send(text):
            path = f"/api/eval/conversations/{conversation_id}/messages"
            return [m["text"] for m in client.post(path, json={"text": text}).json()["messages"]]

        send.id = conversation_id
        send.token = issue({"c": conversation_id})
        send.opening = response.json()["messages"]
        return send

    return start
