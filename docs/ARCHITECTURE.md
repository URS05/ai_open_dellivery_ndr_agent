# Architecture

One FastAPI service with a relational database. The TMS owns shipment state and this service owns conversations.

```mermaid
flowchart LR
  Customer --> API[api.py]
  API --> Rules[conversation.py]
  Rules --> Reader[language.py]
  Rules --> TMSClient[tms.py]
  Rules --> DB[(database)]
  TMSClient --> TMS[TMS]
```

| Module | Responsibility |
|---|---|
| `desk.py`, `chat.py`, `views.py` | Desk and customer chat APIs and what each may see |
| `frontend/src` | Three screens sharing one transcript and composer |
| `api.py` | Evaluator contract and one turn at a time per conversation |
| `conversation.py` | Decides the reply and the permitted action |
| `language.py` | Reads language, intent, date, slot and address from a message |
| `assistant.py` | Optional model reading with fallback, for messages the rules cannot parse |
| `worker.py` | Polling, one reminder, desk handover and opt out retries |
| `tms.py` | Rate limit, retries, idempotency and reconciliation |
| `db.py`, `security.py` | Persistence, encryption and hashing |

The reader only proposes. Rules validate the proposal, the customer confirms it, and only then is it written.

## Write safety

1. The operation is stored with a key derived from the conversation, action and payload.
2. The write is sent with that key as `Idempotency-Key`.
3. After a timeout or server error the shipment is read. If the change is there, nothing is resent.
4. Otherwise the same key is retried. If the outcome is still unknown, a person takes over.

## Frontend layout

| Folder | Holds |
|---|---|
| `api` | Types, the fetch client and every endpoint |
| `domain` | Labels, formatting and pure functions such as merging messages with history |
| `hooks` | Polling and the hash route |
| `components` | Shared pieces and shadcn/ui |
| `features` | One folder per screen |

`app/domain.py` holds the case states, lanes and shared types for the backend.
