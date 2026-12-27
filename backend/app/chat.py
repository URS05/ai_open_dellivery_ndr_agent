from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app import views
from app.api import Db, Inbound, MakeTMS
from app.conversation import set_language, take_turn
from app.db import Case
from app.locking import locked

router = APIRouter(prefix="/api/chat")


class Language(BaseModel):
    language: Literal["en", "hinglish", "hi", "ta"]


@router.get("/{case_id}")
def show(case_id: str, db: Db) -> views.ChatView:
    if not (case := db.get(Case, case_id)):
        raise HTTPException(404, "Conversation not found")
    return views.chat(db, case)


@router.post("/{case_id}/messages")
def send(case_id: str, body: Inbound, db: Db, make_tms: MakeTMS) -> views.ChatView:
    with locked(db, case_id) as case:
        take_turn(db, make_tms(case.tms_api_key), case, body.text)
        return views.chat(db, case)


@router.post("/{case_id}/language")
def language(case_id: str, body: Language, db: Db) -> views.ChatView:
    with locked(db, case_id) as case:
        set_language(db, case, body.language)
        return views.chat(db, case)
