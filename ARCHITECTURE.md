# Architecture

One FastAPI service and one worker share a relational database. The TMS owns shipment state; this product owns conversations.

## System

```text
 Customer                 Desk                    Evaluator
 web chat, SMS, WhatsApp  browser                 script
     |                       |                        |
     v                       v                        v
+------------------------------------------------------------------+
|  API (FastAPI)        chat.py  hooks.py  desk.py  api.py  auth.py |
+------------------------------------------------------------------+
                             |
                             v
              +------------------------------+      +----------------+
              |  conversation.py             |----->| language.py    |
              |  decides reply and action    |      | rules first    |
              +------------------------------+      +----------------+
                  |                     |                   | nothing found
                  v                     v                   v
          +---------------+      +-------------+     +----------------+
          | database      |      | tms.py      |     | assistant.py   |
          | PostgreSQL    |      | rate limit  |     | NVIDIA, Gemini,|
          +---------------+      | retry       |     | Cloudflare     |
                  ^              +-------------+     +----------------+
                  |                     |
          +---------------+             v
          | worker.py     |------> +-------------+
          | poll, remind, |        | TMS sandbox |
          | hand over     |        +-------------+
          +---------------+
```

## One customer turn

```text
message in
   |
   v
STOP? ------------- yes --> opt out in TMS --> opted_out, no more messages
   | no
   v
read intent, day, slot, address   (rules, then a model if nothing is found)
   |
   v
is a confirmation pending and is this reply only yes words?
   |                                   |
   | yes                               | no
   v                                   v
write to TMS once                  collect the missing detail,
   |                               then ask "Should I book it?"
   v
confirmed by TMS? -- yes --> resolved
   | unknown
   v
human_review
```

## Case states

```text
awaiting_customer <----> awaiting_confirmation ---- yes ----> resolved
        |                          |
        +----- no reply, unclear, unknown write -----+
        |                                            v
        |                                      human_review
        |                                            |
        |                                        take over
        |                                            v
        |                                     human_takeover ----> closed
        |
        +----- polite refusal ----> closed
        +----- STOP ----> opted_out
```

## Write safety

```text
store operation (key = conversation + action + payload)
   |
   v
send with Idempotency-Key ---- success ----> done
   |
   | timeout or 5xx
   v
read the shipment ---- change is there ----> done, nothing resent
   |
   | not there
   v
retry with the same key ---- still unknown ----> a person takes over
```

## Data model

```text
+------------------------+        +---------------------------+
| cases                  |1------*| messages                  |
|------------------------|        |---------------------------|
| id (pk)                |        | id (pk), case_id (fk)     |
| tenant, ndr_id (unique)|        | direction, text*          |
| awb, reason_code       |        | created_at, sent_at       |
| brand, cod_amount      |        | external_id (unique)      |
| contact_hash, contact* |        +---------------------------+
| tms_api_key*, draft*   |1------*+---------------------------+
| language, status       |        | events                    |
| outcome, assignee      |        | case_id, kind, actor, at  |
| attempted_at           |        +---------------------------+
| reminded_at            |1------*+---------------------------+
| delivered_at           |        | operations                |
| busy_until             |        | key (pk), case_id, kind,  |
| model_reads, variant   |        | status                    |
+------------------------+        +---------------------------+

users        email (pk), name, role, password_hash, active
opt_outs     tenant + contact_hash (pk)
checkpoints  tenant (pk), page
tms_calls    hashed key, time   (shared call budget)

* encrypted at rest
```

## Endpoints

| Group | Paths |
|---|---|
| Evaluator | `POST /api/eval/conversations`, `POST /api/eval/conversations/{id}/messages` |
| Sign in | `POST /api/auth/login` |
| Desk | `/api/ops/cases`, `/api/ops/cases/{id}` with `takeover`, `messages`, `resume`, `close`, `assign`, `action`; `/api/ops/metrics`, `analytics`, `health`, `me`, `users` |
| Customer chat | `/api/chat/{token}`, `messages`, `language` |
| Incoming | `POST /api/tms/webhook/{secret}`, `POST /api/channels/twilio` |
| Liveness | `GET /health` |

TMS calls made, all under `/v1`: `ndr`, `shipments/{awb}`, `shipments/{awb}/reattempt`, `address`, `payment-mode`, `rto`, `opt-out`, and `pincodes/{pincode}`.

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| Rules first, model as fallback | Cheap, predictable, little data shared | Unusual phrasing may need the desk |
| A model can never confirm | No write from a misread | One more message from the customer |
| Reconcile by reading the shipment | No double booking | An extra TMS call after a failure |
| Polling plus webhook | Survives dropped events | Some TMS calls find nothing |
| Screens poll | Simple, works behind any proxy | Updates take a few seconds |
| Lease column for the turn lock | Works on any database | A second turn is refused, not queued |
| Call budget in the database | API and worker share one limit | A database write per TMS call |
| Desk lists the newest 500 parcels | Fast screens | Older parcels are not listed |

Reasons and when to revisit them are in [DECISIONS.md](docs/DECISIONS.md).

## Code layout

| Path | Holds |
|---|---|
| `backend/app` | API, conversation rules, worker, TMS client; `domain.py` holds states and shared types |
| `frontend/src/api` | Types, the fetch client and every endpoint |
| `frontend/src/domain`, `hooks` | Labels, formatting, polling and the hash route |
| `frontend/src/components`, `features` | Shared pieces, then one folder per screen |
