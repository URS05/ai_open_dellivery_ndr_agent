from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app import api, auth, brands, chat, desk, hooks, tms, users
from app.config import get_settings
from app.db import Sessions, SharedLimiter

SECURITY_HEADERS = {
    "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
}


@asynccontextmanager
async def lifespan(app: FastAPI):
    tms.limiter = SharedLimiter(Sessions)
    with Sessions() as db:
        users.ensure_admin(db)
    yield


brands.load()
app = FastAPI(lifespan=lifespan, title="Dellivery NDR Rescue", version="0.1.0")
for module in (api, auth, desk, chat, hooks):
    app.include_router(module.router)


@app.middleware("http")
async def secure(request: Request, call_next):
    response = await call_next(request)
    if request.url.path not in ("/docs", "/redoc"):
        response.headers.update(SECURITY_HEADERS)
    return response


@app.exception_handler(RequestValidationError)
def invalid_request(request: Request, error: RequestValidationError) -> JSONResponse:
    detail = [{"loc": item["loc"], "msg": item["msg"]} for item in error.errors()]
    return JSONResponse({"detail": detail}, status_code=422)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


if Path(get_settings().web_dir).is_dir():
    app.mount("/", StaticFiles(directory=get_settings().web_dir, html=True), name="web")
