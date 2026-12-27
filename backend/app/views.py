from datetime import datetime

from pydantic import BaseModel

from app.brands import policy
from app.conversation import REPLIES, opted_out
from app.db import Case, Message, User
from app.domain import Status, lane_of
from app.security import issue
from app.users import RANK


class MessageView(BaseModel):
    direction: str
    text: str
    at: datetime


class EventView(BaseModel):
    kind: str
    actor: str
    at: datetime


class Summary(BaseModel):
    id: str
    awb_tail: str
    brand: str
    cod_amount: int
    reason_code: str
    language: str
    status: str
    outcome: str | None
    lane: str
    opened_at: datetime
    assignee: str | None
    preview: str
    last_at: datetime


class Detail(Summary):
    messages: list[MessageView]
    change: dict | None
    timeline: list[EventView]
    chat_token: str | None


class ChatView(BaseModel):
    awb_tail: str
    brand: str
    language: str
    languages: list[str]
    messages: list[MessageView]
    suggestions: list[str]


def messages(case: Case) -> list[MessageView]:
    return [MessageView(direction=m.direction, text=m.text, at=m.created_at) for m in case.messages]


def summary(case: Case, last: Message | None) -> Summary:
    return Summary(
        preview=last.text if last else "",
        last_at=last.created_at if last else case.created_at,
        id=case.id,
        awb_tail=case.awb[-4:],
        brand=case.brand,
        cod_amount=case.cod_amount,
        reason_code=case.reason_code,
        language=case.language,
        status=case.status,
        outcome=case.outcome,
        lane=lane_of(case.status, case.outcome),
        opened_at=case.created_at,
        assignee=case.assignee,
    )


def change(case: Case) -> dict | None:
    if pending := case.draft.get("pending"):
        return {"kind": pending["kind"], "details": pending["body"], "state": "awaiting_yes"}
    if done := case.draft.get("change"):
        return {"kind": done["kind"], "details": done["body"], "state": done["state"]}
    return None


def at_least_supervisor(user: User) -> bool:
    return RANK[user.role] >= RANK["supervisor"]


def detail(case: Case, user: User) -> Detail:
    return Detail(
        **summary(case, case.messages[-1] if case.messages else None).model_dump(),
        messages=messages(case),
        change=change(case),
        timeline=[EventView(kind=e.kind, actor=e.actor, at=e.at) for e in case.events],
        chat_token=issue({"c": case.id}) if at_least_supervisor(user) else None,
    )


def suggestions(case: Case) -> str | None:
    if case.status == Status.AWAITING_CONFIRMATION:
        return "confirm"
    if case.status != Status.AWAITING_CUSTOMER or case.draft.get("asking"):
        return None
    return {"ADDRESS_ISSUE": None, "COD_NOT_READY": "cod"}.get(case.reason_code, "schedule")


def chat(db, case: Case) -> ChatView:
    kind = None if opted_out(db, case) else suggestions(case)
    return ChatView(
        awb_tail=case.awb[-4:],
        brand=case.brand,
        language=case.language,
        languages=list(policy(case.brand).languages),
        messages=messages(case),
        suggestions=REPLIES[case.language]["chips"][kind] if kind else [],
    )
