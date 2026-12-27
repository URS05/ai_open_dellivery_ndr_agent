import argparse
import json
import os
import time
from concurrent.futures import ThreadPoolExecutor
from itertools import cycle
from statistics import quantiles

import httpx

QUESTION = "do you deliver on sunday?"


def summarise(samples: list[tuple[float, int]], seconds: float) -> dict:
    cuts = quantiles([took for took, _ in samples], n=100)
    return {
        "requests": len(samples),
        "per_second": round(len(samples) / seconds),
        "p50_ms": round(cuts[49] * 1000),
        "p95_ms": round(cuts[94] * 1000),
        "failed": sum(status >= 500 or status == 0 for _, status in samples),
        "refused": sum(400 <= status < 500 for _, status in samples),
    }


def timed(client: httpx.Client, call: tuple) -> tuple[float, int]:
    method, path, body = call
    started = time.perf_counter()
    try:
        status = client.request(method, path, json=body).status_code
    except httpx.HTTPError:
        status = 0
    return time.perf_counter() - started, status


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://localhost:8000")
    parser.add_argument("--requests", type=int, default=500)
    parser.add_argument("--workers", type=int, default=20)
    args = parser.parse_args()
    account = {"email": os.environ["ADMIN_EMAIL"], "password": os.environ["ADMIN_PASSWORD"]}
    with httpx.Client(base_url=args.url, timeout=30) as client:
        session = client.post("/api/auth/login", json=account).raise_for_status().json()
        client.headers["Authorization"] = f"Bearer {session['token']}"
        cases = client.get("/api/ops/cases").raise_for_status().json()[:50]
        chats = [client.get(f"/api/ops/cases/{case['id']}").json() for case in cases]
        groups: dict[str, list[tuple]] = {
            "board": [("GET", "/api/ops/cases", None)],
            "metrics": [("GET", "/api/ops/metrics", None)],
            "insights": [("GET", "/api/ops/analytics", None)],
            "chat view": [("GET", f"/api/chat/{c['chat_token']}", None) for c in chats],
            "chat turn": [
                ("POST", f"/api/chat/{c['chat_token']}/messages", {"text": QUESTION}) for c in chats
            ],
        }
        report = {}
        with ThreadPoolExecutor(args.workers) as pool:
            for name, calls in groups.items():
                batch = [call for _, call in zip(range(args.requests), cycle(calls), strict=False)]
                started = time.perf_counter()
                samples = list(pool.map(lambda call: timed(client, call), batch))
                report[name] = summarise(samples, time.perf_counter() - started)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
