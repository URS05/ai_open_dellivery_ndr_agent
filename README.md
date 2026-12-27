# Delivery Saathi

Recovers failed cash on delivery shipments. It talks to the customer in English, Hinglish, Hindi or Tamil, confirms what they want, and writes the result back to the TMS without ever booking the same action twice. Built for Dellivery's NDR rescue pilot.

![Delivery Saathi control tower](docs/screenshots/overview.png)

Parcels come from the TMS sandbox. The customer replies behind this screen were scripted, since the sandbox has no real customers.

## Quick start

```bash
cp .env.example .env
sed -i.bak "s/^APP_SECRET=.*/APP_SECRET=$(openssl rand -hex 32)/" .env && rm .env.bak
sed -i.bak "s/^ENABLE_EVAL_API=.*/ENABLE_EVAL_API=true/" .env && rm .env.bak
sed -i.bak "s/^ADMIN_EMAIL=.*/ADMIN_EMAIL=you@example.com/" .env && rm .env.bak
sed -i.bak "s/^ADMIN_PASSWORD=.*/ADMIN_PASSWORD=$(openssl rand -hex 12)/" .env && rm .env.bak
docker compose up --build
```

The desk is at http://localhost:8000. Sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`. Open a parcel to copy its customer chat link. API documentation is at http://localhost:8000/docs.

Optional settings in `.env`: any of `NVIDIA_API_KEY`, `GEMINI_API_KEY` or `CLOUDFLARE_API_TOKEN` with `CLOUDFLARE_ACCOUNT_ID` lets a model read messages the rules cannot, tried in that order, and `TMS_API_KEY` lets the worker poll for new failed deliveries.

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

## Try a conversation

Create a sandbox key with `POST /v1/sandbox/tenants` on the TMS, pick an AWB from `GET /v1/ndr`, then:

```bash
curl -s localhost:8000/api/eval/conversations \
  -H 'content-type: application/json' \
  -d '{"awb": "<awb>", "tms_api_key": "<key>"}'

curl -s localhost:8000/api/eval/conversations/<conversation_id>/messages \
  -H 'content-type: application/json' \
  -d '{"text": "tomorrow evening please"}'
```

## Development

```bash
cd backend
uv sync
uv run pytest
uv run ruff check .
uv run mypy app
uv run python -m app.evaluate --format md --output ../artifacts/eval/latest.md

cd ../frontend
npm install
npm test
npm run e2e
npm run dev
```

`npm run e2e` drives the running app in Chrome against the TMS sandbox and reads the admin account from `.env`.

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
| `docs` | Architecture and decisions |
| `problem` | Client brief and supplied data |

See [CONTRIBUTING](CONTRIBUTING.md), [SECURITY](SECURITY.md), [ACCESSIBILITY](ACCESSIBILITY.md), [architecture](docs/ARCHITECTURE.md) and [decisions](docs/DECISIONS.md).
