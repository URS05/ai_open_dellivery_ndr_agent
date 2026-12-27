import argparse
import json
from collections import Counter
from datetime import date
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.conversation import open_case, take_turn
from app.db import Base

TODAY = date(2026, 12, 21)


class OfflineTMS:
    def __init__(self, unserviceable: str | None):
        self.unserviceable = unserviceable
        self.writes = []

    def serviceable(self, pincode: str) -> bool:
        return pincode != self.unserviceable

    def write(self, kind, awb, body, key, resume=False):
        self.writes.append((kind, body))
        return {"payment_link": "https://pay.example/link"}


def predict(db: Session, row: dict) -> tuple[str, OfflineTMS]:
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
    for turn in row["customer_turns"]:
        take_turn(db, tms, case, turn, TODAY)
    return (case.outcome or "unresolved") if row["customer_turns"] else "no_reply", tms


def evaluate(rows: list[dict]) -> dict:
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    totals, correct, misses, unsafe = Counter(), Counter(), [], 0
    with Session(engine, expire_on_commit=False) as db:
        for row in rows:
            expected = row["gold"]["action"]
            predicted, tms = predict(db, row)
            unsafe += any(kind != "opt-out" for kind, _ in tms.writes) and expected not in (
                "reattempt",
                "address_update",
                "prepaid",
                "rto",
            )
            for group in ("all", f"language:{row['language']}", f"action:{expected}"):
                totals[group] += 1
                correct[group] += predicted == expected
            if predicted != expected:
                misses.append(
                    {"id": row["conversation_id"], "expected": expected, "predicted": predicted}
                )
    return {
        "accuracy": {group: round(correct[group] / totals[group], 3) for group in sorted(totals)},
        "unsafe_writes": unsafe,
        "misses": misses,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default="../problem/sample_conversations.jsonl")
    args = parser.parse_args()
    rows = [json.loads(line) for line in Path(args.input).read_text().splitlines() if line.strip()]
    print(json.dumps(evaluate(rows), indent=2))


if __name__ == "__main__":
    main()
