from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.api import router

app = FastAPI(title="Dellivery NDR Rescue", version="0.1.0")
app.include_router(router)


@app.exception_handler(RequestValidationError)
def invalid_request(request: Request, error: RequestValidationError) -> JSONResponse:
    detail = [{"loc": item["loc"], "msg": item["msg"]} for item in error.errors()]
    return JSONResponse({"detail": detail}, status_code=422)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
