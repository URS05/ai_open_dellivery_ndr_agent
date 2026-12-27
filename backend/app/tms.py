import threading
import time
from collections import defaultdict, deque

import httpx

from app.config import get_settings

ATTEMPTS = 4
BUDGET_SECONDS = 20
sleep = time.sleep
clock = time.monotonic


class TMSError(Exception):
    pass


class TMSRejected(TMSError):
    def __init__(self, status: int):
        super().__init__(f"TMS rejected the request with status {status}")
        self.status = status


class TMSUnavailable(TMSError):
    pass


class RateLimiter:
    def __init__(self):
        self.calls: dict[str, deque[float]] = defaultdict(deque)
        self.lock = threading.Lock()

    def delay(self, key: str, limit: int) -> float:
        with self.lock:
            calls, current = self.calls[key], time.monotonic()
            while calls and current - calls[0] >= 60:
                calls.popleft()
            if len(calls) < limit:
                calls.append(current)
                return 0
            return 60 - (current - calls[0])

    def allow(self, key: str, limit: int) -> bool:
        return not self.delay(key, limit)

    def wait(self, key: str, limit: int) -> float:
        waited = 0.0
        while pause := self.delay(key, limit):
            sleep(pause)
            waited += pause
        return waited


class Deadline:
    def __init__(self):
        self.at = clock() + BUDGET_SECONDS

    def passed(self) -> bool:
        return clock() >= self.at


limiter = RateLimiter()
http = httpx.Client(timeout=8)

WRITES = {
    "reattempt": lambda ship, body: (
        ship.get("next_attempt") == {"date": body["date"], "slot": body["slot"]}
    ),
    "address": lambda ship, body: all(ship["address"].get(k) == v for k, v in body.items()),
    "payment-mode": lambda ship, body: ship["payment_mode"].startswith("PREPAID"),
    "rto": lambda ship, body: ship["status"].startswith("RTO"),
    "opt-out": lambda ship, body: ship["opted_out"],
}


class TMS:
    def __init__(self, api_key: str, client: httpx.Client | None = None):
        self.api_key = api_key
        self.client = client or http

    def _send(self, method: str, path: str, deadline: Deadline, **kwargs) -> httpx.Response | None:
        deadline.at += limiter.wait(self.api_key, get_settings().tms_requests_per_minute)
        try:
            headers = {"Authorization": f"Bearer {self.api_key}", **kwargs.pop("headers", {})}
            url = get_settings().tms_base_url + path
            return self.client.request(method, url, headers=headers, **kwargs)
        except httpx.TransportError:
            return None

    def _parse(self, response: httpx.Response | None) -> dict | None:
        if response is None or response.status_code == 429 or response.status_code >= 500:
            return None
        if response.status_code >= 400:
            raise TMSRejected(response.status_code)
        try:
            return response.json()
        except ValueError:
            return None

    def _backoff(self, response: httpx.Response | None, attempt: int) -> None:
        retry_after = response.headers.get("Retry-After", "") if response is not None else ""
        sleep(int(retry_after) if retry_after.isdigit() else 0.5 * 2**attempt)

    def get(self, path: str, deadline: Deadline | None = None, **params) -> dict:
        deadline = deadline or Deadline()
        for attempt in range(ATTEMPTS):
            response = self._send("GET", path, deadline, params=params or None)
            data = self._parse(response)
            if data is not None:
                return data
            if deadline.passed():
                break
            self._backoff(response, attempt)
        raise TMSUnavailable("TMS read failed")

    def ndr(self, awb: str) -> dict | None:
        return next(iter(self.get("/v1/ndr", awb=awb)["data"]), None)

    def open_deliveries(self, page: int) -> dict:
        return self.get("/v1/ndr", status="open", page=page, per_page=50)

    def shipment(self, awb: str, deadline: Deadline | None = None) -> dict:
        return self.get(f"/v1/shipments/{awb}", deadline)

    def serviceable(self, pincode: str) -> bool:
        try:
            data = self.get(f"/v1/pincodes/{pincode}")
        except TMSRejected:
            return False
        return bool(data.get("valid") and data.get("serviceable"))

    def write(self, kind: str, awb: str, body: dict, key: str, resume: bool = False) -> dict:
        applied, deadline = WRITES[kind], Deadline()
        if resume and applied(ship := self.shipment(awb, deadline), body):
            return ship
        for attempt in range(ATTEMPTS):
            response = self._send(
                "POST",
                f"/v1/shipments/{awb}/{kind}",
                deadline,
                json=body,
                headers={"Idempotency-Key": key},
            )
            data = self._parse(response)
            if data is not None:
                return data
            self._backoff(response, attempt)
            if response is None or response.status_code != 429:
                ship = self.shipment(awb, deadline)
                if applied(ship, body):
                    return ship
            if deadline.passed():
                break
        raise TMSUnavailable("TMS write outcome unknown")
