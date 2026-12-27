from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app import views
from app.api import Db, Inbound, MakeTMS
from app.config import get_settings
from app.conversation import set_language, take_turn
from app.db import Case
from app.locking import locked
from app.security import read_token
from app.users import throttle

router = APIRouter(prefix="/api/chat")


class Language(BaseModel):
    language: Literal["en", "hinglish", "hi", "ta"]


def linked_case(token: str) -> str:
    link = read_token(token, get_settings().chat_link_days * 86400)
    if not link or "c" not in link:
        raise HTTPException(404, "This chat link is not valid")
    return link["c"]


CaseId = Annotated[str, Depends(linked_case)]


@router.get("/{token}")
def show(case_id: CaseId, db: Db) -> views.ChatView:
    if not (case := db.get(Case, case_id)):
        raise HTTPException(404, "Conversation not found")
    return views.chat(db, case)


@router.post("/{token}/messages")
def send(case_id: CaseId, body: Inbound, db: Db, make_tms: MakeTMS) -> views.ChatView:
    throttle(f"chat:{case_id}", get_settings().chat_messages_per_minute)
    with locked(db, case_id) as case:
        take_turn(db, make_tms(case.tms_api_key), case, body.text)
        return views.chat(db, case)


@router.post("/{token}/language")
def language(case_id: CaseId, body: Language, db: Db) -> views.ChatView:
    throttle(f"chat:{case_id}", get_settings().chat_messages_per_minute)
    with locked(db, case_id) as case:
        set_language(db, case, body.language)
        return views.chat(db, case)
