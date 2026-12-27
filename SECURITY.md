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
| Desk accounts | Named users with operator, supervisor and admin roles. Passwords hashed with scrypt. Signed sessions expire after `SESSION_HOURS`. Disabled users are refused at once |
| Chat links | Signed, expire after `CHAT_LINK_DAYS` and are shown only to supervisors and admins |
| Rate limits | Five login attempts a minute per account and `CHAT_MESSAGES_PER_MINUTE` per chat |
| Webhooks | The TMS webhook needs a secret path and only its AWB is trusted. Messaging replies need a valid provider signature and are processed once |
| Desk actions | Supervisors only, after takeover, under the same rules as a customer yes |
| Customer numbers | Stored, encrypted, only when a messaging channel is set up |
| Retention | Messages and keys of finished cases are erased after `RETENTION_DAYS` |
| Browser | Content security policy, no referrer and no content sniffing. Message text is rendered as text |
| Opt out | Stored before the TMS is called and checked before every reply |

## Known limits

- A customer chat link is a bearer link. Anyone holding it before it expires can read that conversation and confirm changes.
- Sessions cannot be revoked one at a time. Disable the account to cut access. No single sign on or second factor.
- Free text sent to a model can still contain names or street words. Free tiers may log it or train on it, so use them only with sample data.
- Evaluator routes have no user login. A caller needs the TMS key to start a conversation and the random conversation id to continue it. Keep them disabled outside testing.
- Login and chat limits are held per process and the evaluator routes have none. The TMS budget is shared.
- The webhook secret is part of the address, so a proxy that logs addresses will record it.
- `problem/*.jsonl` holds the supplied sample data, including customer like fields. Do not add real customer data to this repository.
- Rotating `APP_SECRET` makes existing encrypted rows unreadable.
