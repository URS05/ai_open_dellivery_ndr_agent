FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend ./
RUN npm run build

FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim
WORKDIR /srv
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev
COPY backend/alembic.ini backend/brands.example.json ./
COPY backend/migrations migrations
COPY backend/app app
COPY --from=web /web/dist web
RUN useradd --system ndr
USER ndr
EXPOSE 8000
CMD ["sh", "-c", ".venv/bin/alembic upgrade head && (.venv/bin/python -m app.worker &) && exec .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000 --no-access-log"]
