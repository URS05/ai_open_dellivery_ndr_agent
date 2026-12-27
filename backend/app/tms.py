import threading
import time
from collections import defaultdict, deque

import httpx

from app.config import get_settings

ATTEMPTS = 4
sleep = time.sleep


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

    def wait(self, key: str, limit: int) -> None:
        while pause := self.delay(key, limit):
            sleep(pause)


limiter = RateLimiter()
http = httpx.Client(timeout=15)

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

    def _send(self, method: str, path: str, **kwargs) -> httpx.Response | None:
        limiter.wait(self.api_key, get_settings().tms_requests_per_minute)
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

    def get(self, path: str, **params) -> dict:
        for attempt in range(ATTEMPTS):
            response = self._send("GET", path, params=params or None)
            data = self._parse(response)
            if data is not None:
                return data
            self._backoff(response, attempt)
        raise TMSUnavailable("TMS read failed")

    def ndr(self, awb: str) -> dict | None:
        return next(iter(self.get("/v1/ndr", awb=awb)["data"]), None)

    def open_deliveries(self, page: int) -> dict:
        return self.get("/v1/ndr", status="open", page=page, per_page=50)

    def shipment(self, awb: str) -> dict:
        return self.get(f"/v1/shipments/{awb}")

    def serviceable(self, pincode: str) -> bool:
        try:
            data = self.get(f"/v1/pincodes/{pincode}")
        except TMSRejected:
            return False
        return bool(data.get("valid") and data.get("serviceable"))

    def write(self, kind: str, awb: str, body: dict, key: str, resume: bool = False) -> dict:
        applied = WRITES[kind]
        if resume and applied(ship := self.shipment(awb), body):
            return ship
        for attempt in range(ATTEMPTS):
            response = self._send(
                "POST",
                f"/v1/shipments/{awb}/{kind}",
                json=body,
                headers={"Idempotency-Key": key},
            )
            data = self._parse(response)
            if data is not None:
                return data
            self._backoff(response, attempt)
            if response is None or response.status_code != 429:
                ship = self.shipment(awb)
                if applied(ship, body):
                    return ship
        raise TMSUnavailable("TMS write outcome unknown")
