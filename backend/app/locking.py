import time
from collections.abc import Iterator
from contextlib import contextmanager

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.conversation import claim, release, stop_while_busy, take_turn, today_ist
from app.db import Case
from app.language import read
from app.tms import TMS

sleep = time.sleep


@contextmanager
def locked(db: Session, case_id: str, wait: int = 0) -> Iterator[Case]:
    case = claim(db, case_id)
    for _ in range(wait):
        if case:
            break
        sleep(1)
        case = claim(db, case_id)
    if not case:
        if db.get(Case, case_id):
            raise HTTPException(409, "A message is already being processed")
        raise HTTPException(404, "Conversation not found")
    try:
        yield case
    finally:
        db.rollback()
        release(db, case)


def answer(db: Session, make_tms: type[TMS], case_id: str, text: str, wait: int = 0) -> list[str]:
    try:
        with locked(db, case_id, wait) as case:
            return take_turn(db, make_tms(case.tms_api_key), case, text)
    except HTTPException as error:
        if error.status_code != 409 or "stop" not in read(text, today_ist()).intents:
            raise
        return stop_while_busy(db, case_id, text)
