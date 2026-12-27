# Decisions

| Decision | Reason | Revisit when |
|---|---|---|
| Rules read first, a model only when they find nothing | Keeps cost and data sharing low and stays usable without a key | Offline replay shows the model should read more |
| NVIDIA Qwen, then Gemini Flash-Lite, then Cloudflare | Best free tier results on ten multilingual messages, with a fallback when one is overloaded | Before real customer data, when free tiers must be replaced |
| The model can never confirm | A write must follow an explicit customer yes read by rules | Never |
| Rate limiter kept in process memory | The API and worker each limit themselves and both honour `Retry-After` | Combined traffic on one key is rejected often |
| Reconcile by reading the shipment | The TMS has no operation status endpoint | It adds one |
| TMS key stored encrypted per conversation | Later turns must write back and only the first request carries the key | Tenants are registered up front |
| Board that sorts by who has to act, not a chart dashboard | The desk job is to clear parcels before the courier run | The operations lead needs trends |
| Plain CSS with a few tokens | Three screens do not need a component library | Shared controls multiply |
| Screens poll every 3 seconds | Simpler than a server stream | Many desks watch at once |
| A rescue counts only when the TMS reports `DELIVERED` | A booking is not a delivery | The sandbox never reports one, so the figure stays at zero there |
| Model cost is calls multiplied by `MODEL_READ_COST_INR` | Free tiers bill nothing and token usage is not recorded | A paid plan is chosen |
| Turn lock held as a lease column | Works across processes on any database | Turns need queueing instead of rejection |

## Operations

- The TMS call budget lives in the database, so the app and the worker share it. A Postgres advisory lock keeps two processes from taking the same slot.
- The webhook trusts nothing but the AWB, which is looked up again with our own key. Polling still runs because the TMS drops events.
- A desk action goes through the same confirm step as a customer yes, so brand rules, date rules, idempotency and reconciliation are identical.
- Messages are sent at least once. A crash between sending and recording repeats one message.
- Calls are off unless the operator and the brand both allow it, happen once, and only between 9 am and 9 pm IST.
- A/B openings differ only by an example reply. Address cases are left out because the example does not fit.

## Confirmation and STOP

- A write needs a reply made only of yes words, to the confirmation question that was just asked. Anything else asks again.
- STOP is recorded even while another turn holds the case.
- One TMS operation gives up after about 20 seconds of TMS time, plus any wait for the shared call budget.

## Not built yet

- Board paging beyond 500 parcels
- Delivery and read receipts from the messaging provider
- Approved WhatsApp templates, which Meta requires before a business can message first

## Measured baseline

`uv run python -m app.evaluate` replays the 300 supplied conversations. The reader was written after reading samples from that file, so its score shows the rules fit those phrasings and not how well they generalise.
