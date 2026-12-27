# Test results

Run on one laptop with Docker, 27 December 2026. The numbers compare changes and do not predict a server.

## Feed

The sandbox feed was ingested in full: 1,995 open parcels (the other 5 of 2,000 were already closed), in 66 seconds under the 28 calls a minute budget.

## Load

`ADMIN_EMAIL=... ADMIN_PASSWORD=... uv run python -m app.loadtest --url <address>`, 500 requests each, 20 at a time, 1,995 parcels in the database. No request failed or was refused.

| Request | Per second | Median ms | 95th ms |
|---|---|---|---|
| Board | 157 | 123 | 172 |
| Metrics | 171 | 112 | 172 |
| Insights, 30 days | 55 | 352 | 479 |
| Customer chat view | 561 | 29 | 74 |
| Customer message without a TMS write | 189 | 103 | 142 |

Writes to the TMS were not load tested. They are capped by the TMS at 30 calls a minute, so about 30 bookings a minute at best.

## Failure drills

| Drill | Result |
|---|---|
| TMS unreachable, customer says yes | "We could not confirm your request yet" after 8 seconds, case sent to the desk, write marked unknown |
| TMS unreachable, customer says STOP | Silenced at once, TMS update queued for retry |
| Every model refuses | Each one tried in order, then the customer is asked to say it again |
| TMS accepts no connection and never answers | The reply arrives within the budget and the case goes to the desk |
| Database restarted | The app answered again without a restart |

## Review

An independent review of the whole application found confirmation, STOP, hand back, privacy and retry faults that the tests had missed. Each was reproduced as a failing test in `backend/tests/test_safety.py` and then fixed. The 300 sample conversations gave the same outcomes before and after.

## A/B

With `AB_OPENINGS=true` the feed split into 783 A and 750 B; 462 address cases are left out. Insights compares booking rates. No result exists yet, because that needs real customers.

## Still to do by a person

- Screen reader check
- Native speaker review of Hindi, Tamil and Hinglish
- A live messaging provider and a phone
- Independent security review
