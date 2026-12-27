# Dellivery NDR Rescue

Recovers failed cash on delivery shipments. It talks to the customer in English, Hinglish, Hindi or Tamil, confirms what they want, and writes the result back to the TMS without ever booking the same action twice.

## Quick start

```bash
cp .env.example .env
sed -i.bak "s/^APP_SECRET=.*/APP_SECRET=$(openssl rand -hex 32)/" .env && rm .env.bak
sed -i.bak "s/^ENABLE_EVAL_API=.*/ENABLE_EVAL_API=true/" .env && rm .env.bak
sed -i.bak "s/^OPS_TOKEN=.*/OPS_TOKEN=$(openssl rand -hex 16)/" .env && rm .env.bak
docker compose up --build
```

The desk is at http://localhost:8000 and asks for `OPS_TOKEN`. Open a parcel to copy its customer chat link. API documentation is at http://localhost:8000/docs.

Optional settings in `.env`: `GEMINI_API_KEY` lets Gemini read messages the rules cannot, and `TMS_API_KEY` lets the worker poll for new failed deliveries.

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
uv run python -m app.evaluate

cd ../frontend
npm install
npm test
npm run dev
```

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
