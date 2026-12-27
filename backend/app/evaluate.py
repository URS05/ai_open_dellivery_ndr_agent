import argparse
import csv
import io
import json
import statistics
import time
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.assistant import providers
from app.conversation import open_case, take_turn
from app.db import Base
from app.tms import TMS

TODAY = date(2026, 12, 21)
WRITE_ACTIONS = ("reattempt", "address_update", "prepaid", "rto")
ADDRESS_FIELDS = ("line1", "landmark", "pincode")
CASE_COLUMNS = ("id", "language", "reason", "expected", "predicted", "match", "latency_ms")


class OfflineTMS(TMS):
    def __init__(self, unserviceable: str | None):
        self.unserviceable = unserviceable
        self.writes: list[tuple[str, dict]] = []

    def serviceable(self, pincode: str) -> bool:
        return pincode != self.unserviceable

    def write(self, kind, awb, body, key, resume=False):
        self.writes.append((kind, body))
        return {"payment_link": "https://pay.example/link"}


def replay(db: Session, row: dict) -> tuple[dict, list, int]:
    tms = OfflineTMS(row["gold"].get("must_reject_pincode"))
    ndr = {
        "ndr_id": row["conversation_id"],
        "awb": row["conversation_id"],
        "reason_code": row["reason_code"],
        "brand": row["brand"],
        "cod_amount": 0,
        "customer": {},
        "address": {"city": row["city"]},
    }
    case = open_case(db, "eval", "eval", ndr, row["conversation_id"])
    started = time.perf_counter()
    for turn in row["customer_turns"]:
        take_turn(db, tms, case, turn, TODAY)
    elapsed = (time.perf_counter() - started) * 1000 / max(len(row["customer_turns"]), 1)
    predicted = (case.outcome or "unresolved") if row["customer_turns"] else "no_reply"
    expected = row["gold"]["action"]
    result = {
        "id": row["conversation_id"],
        "language": row["language"],
        "reason": row["reason_code"],
        "expected": expected,
        "predicted": predicted,
        "match": predicted == expected,
        "latency_ms": round(elapsed, 1),
    }
    return result, tms.writes, case.model_reads


def ratio(hits: int, total: int) -> float | None:
    return round(hits / total, 3) if total else None


def macro_f1(cases: list[dict]) -> float:
    scores = []
    for label in {case["expected"] for case in cases}:
        hit = sum(c["match"] for c in cases if c["expected"] == label)
        claimed = sum(c["predicted"] == label for c in cases)
        actual = sum(c["expected"] == label for c in cases)
        scores.append(2 * hit / (claimed + actual))
    return round(statistics.mean(scores), 3)


def address_scores(pairs: list[tuple[dict, dict]]) -> dict:
    def same(written: str, gold: str) -> bool:
        return written.strip().casefold() == gold.strip().casefold()

    return {
        field: ratio(
            sum(same(body.get(field, ""), gold[field]) for body, gold in pairs), len(pairs)
        )
        for field in ADDRESS_FIELDS
        if pairs
    }


def evaluate(rows: list[dict]) -> dict:
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    cases, addresses, unsafe, model_reads, rejected, bad_pincodes = [], [], 0, 0, 0, 0
    with Session(engine, expire_on_commit=False) as db:
        for row in rows:
            result, writes, reads = replay(db, row)
            cases.append(result)
            model_reads += reads
            bodies = [body for kind, body in writes if kind == "address"]
            unsafe += result["expected"] not in WRITE_ACTIONS and any(
                kind != "opt-out" for kind, _ in writes
            )
            if result["expected"] == "address_update":
                addresses.append((bodies[-1] if bodies else {}, row["gold"]))
            if bad := row["gold"].get("must_reject_pincode"):
                bad_pincodes += 1
                rejected += all(body["pincode"] != bad for body in bodies)

    totals: Counter = Counter()
    correct: Counter = Counter()
    confusion: defaultdict[str, Counter] = defaultdict(Counter)
    for case in cases:
        confusion[case["expected"]][case["predicted"]] += 1
        groups = (
            "all",
            f"language:{case['language']}",
            f"reason:{case['reason']}",
            f"action:{case['expected']}",
        )
        for group in groups:
            totals[group] += 1
            correct[group] += case["match"]
    latencies = sorted(case["latency_ms"] for case in cases)
    stops = [case for case in cases if case["expected"] == "opt_out"]
    return {
        "total": len(cases),
        "models": [name for name, _ in providers()],
        "accuracy": {group: ratio(correct[group], totals[group]) for group in sorted(totals)},
        "macro_f1": macro_f1(cases),
        "confusion": {expected: dict(found) for expected, found in sorted(confusion.items())},
        "address_fields": address_scores(addresses),
        "rejected_pincode_recall": ratio(rejected, bad_pincodes),
        "stop_recall": ratio(sum(case["match"] for case in stops), len(stops)),
        "stop_false_positives": sum(
            case["predicted"] == "opt_out" and case["expected"] != "opt_out" for case in cases
        ),
        "unsafe_writes": unsafe,
        "model_reads": model_reads,
        "latency_ms": {
            "median": statistics.median(latencies),
            "p95": latencies[int(0.95 * (len(latencies) - 1))],
        },
        "misses": [case for case in cases if not case["match"]],
        "cases": cases,
    }


def table(header: tuple, rows: list) -> str:
    lines = [header, ("---",) * len(header), *rows]
    return "\n".join("| " + " | ".join(str(cell) for cell in line) + " |" for line in lines)


def render(report: dict, kind: str) -> str:
    if kind == "json":
        return json.dumps(report, indent=2)
    if kind == "csv":
        buffer = io.StringIO()
        writer = csv.DictWriter(buffer, CASE_COLUMNS)
        writer.writeheader()
        writer.writerows(report["cases"])
        return buffer.getvalue()
    headline = [
        (name, report[name])
        for name in (
            "total",
            "macro_f1",
            "stop_recall",
            "stop_false_positives",
            "rejected_pincode_recall",
            "unsafe_writes",
            "model_reads",
        )
    ]
    sections = [
        "# Evaluation report",
        table(("Measure", "Value"), headline),
        "## Accuracy",
        table(("Group", "Score"), list(report["accuracy"].items())),
        "## Address fields",
        table(("Field", "Score"), list(report["address_fields"].items())),
        "## Misses",
        table(CASE_COLUMNS, [[case[c] for c in CASE_COLUMNS] for case in report["misses"]]),
    ]
    return "\n\n".join(sections) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default="../problem/sample_conversations.jsonl")
    parser.add_argument("--output")
    parser.add_argument("--format", choices=("json", "md", "csv"), default="json")
    args = parser.parse_args()
    rows = [json.loads(line) for line in Path(args.input).read_text().splitlines() if line.strip()]
    output = render(evaluate(rows), args.format)
    if not args.output:
        print(output)
        return
    Path(args.output).parent.mkdir(parents=True, exist_ok=True)
    Path(args.output).write_text(output)


if __name__ == "__main__":
    main()
