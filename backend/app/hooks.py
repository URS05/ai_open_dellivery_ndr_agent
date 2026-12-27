import hmac
from typing import Annotated
from urllib.parse import parse_qsl

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import channels
from app.api import Db, MakeTMS
from app.config import get_settings
from app.db import Case, Message
from app.domain import FINISHED
from app.locking import answer
from app.tms import TMSError
from app.users import throttle
from app.worker import adopt, deliver_case

router = APIRouter(prefix="/api")


class Delivery(BaseModel):
    awb: str | None = None
    data: dict | None = None


@router.post("/tms/webhook/{secret}")
def tms_webhook(secret: str, body: Delivery, db: Db, make_tms: MakeTMS) -> dict[str, str]:
    settings = get_settings()
    expected, key = settings.webhook_secret, settings.tms_api_key
    if not (expected and key):
        raise HTTPException(404, "Not found")
    if not hmac.compare_digest(secret.encode(), expected.get_secret_value().encode()):
        raise HTTPException(404, "Not found")
    throttle("tms-webhook", settings.tms_requests_per_minute)
    awb = str(body.awb or (body.data or {}).get("awb") or "")
    if not awb:
        raise HTTPException(422, "No AWB")
    try:
        ndr = make_tms(key.get_secret_value()).ndr(awb)
    except TMSError as error:
        raise HTTPException(503, "The TMS is unavailable, try again") from error
    if ndr:
        adopt(db, key.get_secret_value(), ndr)
    return {"status": "ok"}


async def form(request: Request) -> dict[str, str]:
    return dict(parse_qsl((await request.body()).decode(), keep_blank_values=True))


def latest_case(db: Session, phone: str) -> str | None:
    matching = select(Case.id).where(Case.contact_key == channels.contact_key(phone))
    return db.scalar(matching.order_by(Case.status.in_(FINISHED), Case.created_at.desc()).limit(1))


@router.post("/channels/twilio")
def inbound(
    request: Request, db: Db, make_tms: MakeTMS, fields: Annotated[dict, Depends(form)]
) -> Response:
    if not channels.enabled():
        raise HTTPException(404, "Not found")
    signature = request.headers.get("X-Twilio-Signature", "")
    if not channels.signed(signature, request.url.path, fields):
        raise HTTPException(403, "Bad signature")
    sid, text = fields.get("MessageSid"), fields.get("Body", "").strip()[:2000]
    case_id = latest_case(db, fields.get("From", ""))
    seen = db.scalar(select(Message.id).where(Message.external_id == sid))
    if case_id and text and not seen:
        answer(db, make_tms, case_id, text, wait=10)
        case = db.get_one(Case, case_id, populate_existing=True)
        db.refresh(case, ["messages"])
        next(m for m in reversed(case.messages) if m.direction == "inbound").external_id = sid
        db.commit()
        deliver_case(db, case)
    return Response("<Response/>", media_type="application/xml")
