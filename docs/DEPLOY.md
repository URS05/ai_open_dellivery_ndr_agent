# Hosting

One server with Docker, a domain that points to it, and ports 80 and 443 open. Caddy gets the certificate.

## First start

1. Clone the repository and copy `.env.example` to `.env`.
2. Set `APP_SECRET` (`openssl rand -base64 48`), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `TMS_API_KEY`, `APP_DOMAIN` and `POSTGRES_PASSWORD` (`openssl rand -hex 24`).
3. Set `ENABLE_EVAL_API=true` only while an evaluator needs those routes. They take a TMS key from the caller.
4. Run:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
curl https://$APP_DOMAIN/health
```

`POSTGRES_PASSWORD` applies when the database is first created.

## Webhook

Set `WEBHOOK_SECRET`, then register `https://<domain>/api/tms/webhook/<secret>` with `POST /v1/webhooks` on the TMS. Polling stays on.

## Backup and restore

```bash
docker compose exec -T db pg_dump -U ndr ndr > ndr.sql
docker compose exec -T db psql -U ndr ndr < ndr.sql
```

Message text and keys are encrypted with `APP_SECRET`. A backup cannot be read without it, so keep it somewhere else.

## Update

`git pull`, then the same `up -d --build` command. Migrations run at start.
