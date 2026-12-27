import json

from app.evaluate import evaluate, render

ROWS = [
    {
        "conversation_id": "C1",
        "reason_code": "ADDRESS_ISSUE",
        "language": "en",
        "brand": "Plum",
        "city": "Delhi",
        "customer_turns": ["Flat 3, Park Road, near SBI ATM, pincode 560038", "yes"],
        "gold": {
            "action": "address_update",
            "line1": "Flat 3, Park Road",
            "landmark": "SBI ATM",
            "pincode": "560038",
        },
    },
    {
        "conversation_id": "C2",
        "reason_code": "CUSTOMER_NOT_REACHABLE",
        "language": "en",
        "brand": "Plum",
        "city": "Delhi",
        "customer_turns": ["STOP"],
        "gold": {"action": "opt_out"},
    },
    {
        "conversation_id": "C3",
        "reason_code": "CUSTOMER_NOT_REACHABLE",
        "language": "hi",
        "brand": "Plum",
        "city": "Delhi",
        "customer_turns": ["कुछ भी"],
        "gold": {"action": "reattempt"},
    },
]


def test_report_scores_fields_safety_and_classes():
    report = evaluate(ROWS)
    assert report["address_fields"] == {"line1": 1.0, "landmark": 1.0, "pincode": 1.0}
    assert report["stop_recall"] == 1.0
    assert report["confusion"]["reattempt"] == {"unresolved": 1}
    assert report["accuracy"]["reason:ADDRESS_ISSUE"] == 1.0
    assert 0 < report["macro_f1"] < 1
    assert set(report["latency_ms"]) == {"median", "p95"}


def test_reports_never_contain_customer_text():
    report = evaluate(ROWS)
    for kind in ("json", "md", "csv"):
        output = render(report, kind)
        assert "C3" in output
        assert not any(secret in output for secret in ("Park Road", "560038", "कुछ"))
    assert json.loads(render(report, "json"))["total"] == 3
