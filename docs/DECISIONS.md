# Decisions

| Decision | Reason | Revisit when |
|---|---|---|
| Rules based message reader | Works offline, costs nothing and sets a measured baseline | The language model reader is added behind the same function |
| Rate limiter kept in process memory | One API process serves the pilot | A second process or worker shares a TMS key |
| Reconcile by reading the shipment | The TMS has no operation status endpoint | It adds one |
| TMS key stored encrypted per conversation | Later turns must write back and only the first request carries the key | Tenants are registered up front |
| Turn lock held as a lease column | Works across processes on any database | Turns need queueing instead of rejection |

## Not built yet

- Reminder after silence and handover to the desk
- Background poller for new failed deliveries
- Retrying a failed TMS opt out call. The customer is already suppressed locally
- Operations console and customer chat page

## Measured baseline

`uv run python -m app.evaluate` replays the 300 supplied conversations. The reader was written after reading samples from that file, so its score shows the rules fit those phrasings and not how well they generalise.
