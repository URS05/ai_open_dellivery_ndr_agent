from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.conversation import claim, open_case, opted_out, release, take_turn
from app.db import Case, get_db
from app.security import digest
from app.tms import TMS, TMSRejected, TMSUnavailable


def require_eval_api() -> None:
    if not get_settings().enable_eval_api:
        raise HTTPException(404, "Not found")


router = APIRouter(prefix="/api/eval/conversations", dependencies=[Depends(require_eval_api)])


def tms_factory() -> type[TMS]:
    return TMS


Db = Annotated[Session, Depends(get_db)]
MakeTMS = Annotated[type[TMS], Depends(tms_factory)]


class Start(BaseModel):
    awb: str = Field(pattern=r"^[A-Za-z0-9-]{1,64}$")
    tms_api_key: str = Field(min_length=1, max_length=200)


class Inbound(BaseModel):
    text: str = Field(min_length=1, max_length=2000)


class Text(BaseModel):
    text: str


class Turn(BaseModel):
    messages: list[Text]


class Conversation(Turn):
    conversation_id: str


def texts(values: list[str]) -> list[Text]:
    return [Text(text=value) for value in values]


@router.post("", response_model=Conversation)
def start(body: Start, db: Db, make_tms: MakeTMS):
    try:
        ndr = make_tms(body.tms_api_key).ndr(body.awb)
    except TMSRejected as error:
        status = error.status if error.status in (401, 403, 404) else 502
        raise HTTPException(status, "The TMS rejected the lookup") from error
    except TMSUnavailable as error:
        raise HTTPException(503, "The TMS is unavailable, try again") from error
    if not ndr:
        raise HTTPException(404, "No failed delivery found for this AWB")
    tenant = digest(body.tms_api_key)
    contact = digest(ndr["customer"]["phone"])
    try:
        case = open_case(db, tenant, body.tms_api_key, ndr, contact)
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(409, "This conversation is already being created") from error
    opening = [m.text for m in case.messages[:1] if m.direction == "outbound"]
    if opted_out(db, case):
        opening = []
    return Conversation(conversation_id=case.id, messages=texts(opening))


@router.post("/{conversation_id}/messages", response_model=Turn)
def message(
    conversation_id: str,
    body: Inbound,
    db: Db,
    make_tms: MakeTMS,
):
    case = claim(db, conversation_id)
    if not case:
        if db.get(Case, conversation_id):
            raise HTTPException(409, "A message is already being processed")
        raise HTTPException(404, "Conversation not found")
    try:
        replies = take_turn(db, make_tms(case.tms_api_key), case, body.text)
    finally:
        db.rollback()
        release(db, case)
    return Turn(messages=texts(replies))
