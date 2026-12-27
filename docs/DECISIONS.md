# Decisions

| Decision | Reason | Revisit when |
|---|---|---|
| Rules read first, Gemini only when they find nothing | Keeps cost and data sharing low and stays usable without a key | Offline replay shows the model should read more |
| `gemini-3.5-flash-lite` on the paid tier | Low cost, and free tier prompts may be used for training and human review | A cheaper or more accurate model is measured |
| The model can never confirm | A write must follow an explicit customer yes read by rules | Never |
| Rate limiter kept in process memory | The API and worker each limit themselves and both honour `Retry-After` | Combined traffic on one key is rejected often |
| Reconcile by reading the shipment | The TMS has no operation status endpoint | It adds one |
| TMS key stored encrypted per conversation | Later turns must write back and only the first request carries the key | Tenants are registered up front |
| Turn lock held as a lease column | Works across processes on any database | Turns need queueing instead of rejection |

## Not built yet

- Operations console and customer chat page

## Measured baseline

`uv run python -m app.evaluate` replays the 300 supplied conversations. The reader was written after reading samples from that file, so its score shows the rules fit those phrasings and not how well they generalise.
