from collections.abc import Iterator
from contextlib import contextmanager

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.conversation import claim, release
from app.db import Case


@contextmanager
def locked(db: Session, case_id: str) -> Iterator[Case]:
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
