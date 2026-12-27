# Delivery Saathi

Recovers failed cash on delivery shipments. It talks to the customer in English, Hinglish, Hindi or Tamil, confirms what they want, and writes the result back to the TMS without ever booking the same action twice. Built for Dellivery's NDR rescue pilot.

![Delivery Saathi control tower](docs/screenshots/overview.png)

Parcels come from the TMS sandbox. The customer replies behind this screen were scripted, since the sandbox has no real customers.

## Setup

You need one server with Docker, a domain that points to it, and ports 80 and 443 open.

```bash
git clone https://github.com/URS05/delivery-saathi.git
cd delivery-saathi
cp .env.example .env
```

Set these in `.env`. Every other setting in [.env.example](.env.example) has a working default or is optional.

| Setting | Value |
|---|---|
| `APP_SECRET` | `openssl rand -base64 48` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The first desk account. The password needs 12 characters |
| `APP_DOMAIN` | Your domain |
| `POSTGRES_PASSWORD` | `openssl rand -hex 24` |
| `TMS_API_KEY` | Lets the worker poll for new failed deliveries |
| `ENABLE_EVAL_API` | `true` while an evaluator needs those routes |
| `NVIDIA_API_KEY`, `GEMINI_API_KEY`, `CLOUDFLARE_API_TOKEN` with `CLOUDFLARE_ACCOUNT_ID` | Optional model reading |

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

The desk is at `https://<APP_DOMAIN>` and the API documentation at `https://<APP_DOMAIN>/docs`. Backup, restore and webhook steps are in [docs/DEPLOY.md](docs/DEPLOY.md).

## Test logins

The first account comes from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. No password is stored in this repository; the login for a hosted desk is shared with reviewers privately. An admin adds more accounts on the Team page.

| Role | Can |
|---|---|
| Admin | Everything, including adding and disabling people |
| Supervisor | Assign parcels and run desk actions |
| Operator | Work their own and unassigned parcels |

Customers need no login. Open a parcel and use "Copy customer chat link".

## Feature status

| Feature | State |
|---|---|
| Chat in English, Hinglish, Hindi and Tamil | Done, wording needs native speaker review |
| New slot, corrected address, prepaid, return, confirmed before writing | Done |
| Idempotent TMS writes with reconciliation | Done |
| STOP, never message again | Done |
| Reminder, then handover to the desk | Done |
| Control tower, inbox, takeover, roles, insights | Done |
| Cost per booking and per rescue | Done |
| Contact within 30 minutes | Partial: depends on webhook or polling and a live messaging channel |
| SMS and WhatsApp through Twilio | Built, not tried on a live account |
| Voice | Partial: one spoken reminder, not tried live |
| Rescued parcel count | Partial: the sandbox never reports a delivery |
| Desk lists beyond the newest 500 parcels | Not built |

The full list against the brief is in [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) and test results in [docs/TESTING.md](docs/TESTING.md).

## Required endpoints

| Method and path | Body | Returns |
|---|---|---|
| `POST /api/eval/conversations` | `{"awb", "tms_api_key"}` | `{"conversation_id", "messages": [{"text"}]}` |
| `POST /api/eval/conversations/{id}/messages` | `{"text"}` | `{"messages": [{"text"}]}` |

Both return 404 unless `ENABLE_EVAL_API=true`.

The product calls these TMS sandbox endpoints, with the key as a Bearer token and an `Idempotency-Key` on every write: `GET /v1/ndr`, `GET /v1/shipments/{awb}`, `POST /v1/shipments/{awb}/reattempt`, `/address`, `/payment-mode`, `/rto`, `/opt-out`, and `GET /v1/pincodes/{pincode}`. `POST /v1/webhooks` is used once by hand to register the webhook, and the product does not call `POST /v1/sandbox/ndr`.

```bash
export APP_URL=https://your-domain

curl -s $APP_URL/api/eval/conversations \
  -H 'content-type: application/json' \
  -d '{"awb": "<awb>", "tms_api_key": "<key>"}'

curl -s $APP_URL/api/eval/conversations/<conversation_id>/messages \
  -H 'content-type: application/json' \
  -d '{"text": "tomorrow evening please"}'
```

## AI usage log

This log covers the AI used by the running product. It does not cover tools used while building it.

### What it is used for

Rules read every customer message first, in English, Hinglish, Hindi and Tamil. A language model is asked only when the rules find nothing, to work out what the customer meant. It never writes the replies: every message to a customer is a fixed template.

### Models and APIs

Tried in this order. If one fails or returns something invalid, the next is asked. A provider without a key is skipped.

| Order | Provider | Model | Call |
|---|---|---|---|
| 1 | NVIDIA NIM | `qwen/qwen4-35b-a3b` | `POST https://integrate.api.nvidia.com/v1/chat/completions` |
| 2 | Google Gemini | `gemini-3.1-flash-lite` | `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` |
| 3 | Google Gemini | `gemini-3.5-flash-lite` | Same as above |
| 4 | Cloudflare Workers AI | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | `POST https://api.cloudflare.com/client/v4/accounts/{account}/ai/v1/chat/completions` |

The keys are `NVIDIA_API_KEY`, `GEMINI_API_KEY`, and `CLOUDFLARE_API_TOKEN` with `CLOUDFLARE_ACCOUNT_ID`. Model names can be changed in `.env`. The code is in `backend/app/assistant.py`.

### How a call works

```text
customer message
   |
   v
rules understood it? ------------- yes --> no model call
   | no
   v
about an address? ---------------- yes --> no model call
   | no
   v
remove long numbers
   |
   v
send instructions + today's date + the one message   (6 second limit per provider)
   |
   v
expect JSON: {"intent", "day_offset", "slot"}
   |
   v
invalid or failed? --> next provider --> none left --> ask the customer again
```

`intent` is one of `schedule`, `refusal`, `prepaid`, `stop`, `abuse`, `discount` or `unclear`. NVIDIA and Cloudflare are called with temperature 0 and at most 512 output tokens. Gemini is asked for a JSON response.

### What the answer can do

| Model says | Result |
|---|---|
| A day and slot, prepaid or refusal | The product proposes the change and asks the customer. Nothing is written until the customer says yes, and only the rules can read that yes |
| Stop | The customer is opted out at once, with no confirmation |
| Abuse | The conversation is closed politely |
| Discount | The customer is told no offer can be made |

### Privacy, cost and limits

- Only the one message is sent, with runs of four or more digits removed. Names typed by the customer can remain.
- Address cases and messages that look like addresses are never sent.
- Prompts and replies are not stored. The product counts model reads per parcel, for cost reporting, and logs provider failures.
- The keys used so far are free tiers, which may keep or learn from inputs. Use them with sample data only.
- In a replay of the 300 supplied conversations, 4 messages needed a model.
- With no keys at all, the product still works on rules alone.

## Optional connections

| Setting | Effect |
|---|---|
| `WEBHOOK_SECRET` | Accepts TMS events at `/api/tms/webhook/<secret>` |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | Sends chats over SMS, or WhatsApp when the sender starts with `whatsapp:` |
| `PUBLIC_URL` | Public address used to verify replies at `/api/channels/twilio` |
| `VOICE_ENABLED` | One call after silence, for brands with `"voice": true` |
| `AB_OPENINGS` | Splits opening messages into two variants |
| `MESSAGE_COST_INR`, `MODEL_READ_COST_INR` | Prices used for cost per booking and per rescue |

The messaging channel is tested against a stand-in, not a live Twilio account.

## Brand settings

Set `BRAND_POLICY_FILE` to a JSON file to limit languages and actions per seller, for example `brands.example.json`. Actions not listed go to the desk. `messages` rewords greetings and reminders per language; wording must keep STOP and promise nothing. STOP always works.

## Interface

A control tower for the day, a three pane inbox for the conversations, and pages for insights, the team and system health. Built with Tailwind CSS, shadcn/ui components, Recharts and Motion. The number counter is adapted from [Animata](https://github.com/codse/animata) (MIT). Animations stop when the system asks for reduced motion.

## Hosting and testing

See [docs/DEPLOY.md](docs/DEPLOY.md) and [docs/TESTING.md](docs/TESTING.md).

## Layout

| Path | Contents |
|---|---|
| `backend/app` | API, conversation rules, worker and TMS client |
| `frontend/src` | Control tower, inbox, desk pages and customer chat |
| `backend/migrations` | Database migrations |
| `backend/tests` | Unit, integration and contract tests |
| `docs` | Decisions, requirements, testing and hosting |
| `problem` | Client brief and supplied data |

See [CONTRIBUTING](CONTRIBUTING.md), [SECURITY](SECURITY.md), [ACCESSIBILITY](ACCESSIBILITY.md), [architecture](ARCHITECTURE.md) and [decisions](docs/DECISIONS.md).
