# Dellivery NDR Rescue

Recovers failed cash on delivery shipments. It talks to the customer in English, Hinglish, Hindi or Tamil, confirms what they want, and writes the result back to the TMS without ever booking the same action twice.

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

Optional settings in `.env`: any of `NVIDIA_API_KEY`, `GEMINI_API_KEY` or `CLOUDFLARE_API_TOKEN` with `CLOUDFLARE_ACCOUNT_ID` lets a model read messages the rules cannot, tried in that order,, and `TMS_API_KEY` lets the worker poll for new failed deliveries.

## Brand settings

Set `BRAND_POLICY_FILE` to a JSON file to limit languages and actions per seller, for example `brands.example.json`. Actions not listed go to the desk. STOP always works.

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
uv run python -m app.evaluate --format md --output ../artifacts/eval/latest.md

cd ../frontend
npm install
npm test
npm run e2e
npm run dev
```

`npm run e2e` drives the running app in Chrome against the TMS sandbox and reads the admin account from `.env`.

## Layout

| Path | Contents |
|---|---|
| `backend/app` | API, conversation rules, worker and TMS client |
| `frontend/src` | Rescue board, parcel view and customer chat |
| `backend/migrations` | Database migrations |
| `backend/tests` | Unit, integration and contract tests |
| `docs` | Architecture and decisions |
| `problem` | Client brief and supplied data |

See [CONTRIBUTING](CONTRIBUTING.md), [SECURITY](SECURITY.md), [ACCESSIBILITY](ACCESSIBILITY.md), [architecture](docs/ARCHITECTURE.md) and [decisions](docs/DECISIONS.md).
