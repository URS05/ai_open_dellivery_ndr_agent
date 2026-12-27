from app.loadtest import summarise


def test_latency_summary_reports_percentiles_and_failures():
    samples = [(n / 1000, 200) for n in range(1, 101)] + [(1.0, 500), (0.001, 429)]
    result = summarise(samples, seconds=2)
    assert result["requests"] == 102
    assert result["per_second"] == 51
    assert result["failed"] == 1
    assert result["refused"] == 1
    assert 45 <= result["p50_ms"] <= 55
    assert 90 <= result["p95_ms"] <= 100
