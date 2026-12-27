# Security

## Reporting a vulnerability

Use **Security, then Report a vulnerability** on the GitHub repository. Do not open a public issue. Include steps to reproduce and never include real customer data or keys.

## Controls in place

| Area | Control |
|---|---|
| Data at rest | TMS keys, message text and address drafts are encrypted with a key derived from `APP_SECRET` |
| Identifiers | Tenant keys and phone numbers are stored only as keyed hashes |
| Input | Request sizes and formats are validated, and validation errors never echo input |
| Evaluator routes | Disabled unless `ENABLE_EVAL_API=true` |
| Writes | Customer confirmation, stable idempotency keys and state checks before any retry |
| Model privacy | Address conversations and messages with a pincode or landmark are never sent. Long digit runs are redacted |
| Model authority | Output is schema checked and can never confirm a write |
| Desk | Bearer token compared in constant time. The desk is off when `OPS_TOKEN` is empty |
| Browser | Content security policy, no referrer and no content sniffing. Message text is rendered as text |
| Opt out | Stored before the TMS is called and checked before every reply |

## Known limits

- A customer chat link is a bearer link. Anyone holding it can read that conversation and confirm changes. It does not expire.
- The desk has one shared token, so actions are not attributed to a person and there are no roles.
- Free text sent to a model can still contain names or street words. Free tiers may log it or train on it, so use them only with sample data.
- Evaluator routes have no user login. A caller needs the TMS key to start a conversation and the random conversation id to continue it. Keep them disabled outside testing.
- There is no inbound rate limit yet. Place the service behind a gateway that provides one.
- `problem/*.jsonl` holds the supplied sample data, including customer like fields. Do not add real customer data to this repository.
- Rotating `APP_SECRET` makes existing encrypted rows unreadable.
