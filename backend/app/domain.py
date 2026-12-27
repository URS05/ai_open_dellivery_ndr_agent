from enum import StrEnum
from typing import Literal

Language = Literal["en", "hinglish", "hi", "ta"]
Action = Literal["reattempt", "address", "payment-mode", "rto"]
Slot = Literal["morning", "afternoon", "evening"]
Role = Literal["operator", "supervisor", "admin"]


class Status(StrEnum):
    AWAITING_CUSTOMER = "awaiting_customer"
    AWAITING_CONFIRMATION = "awaiting_confirmation"
    HUMAN_REVIEW = "human_review"
    HUMAN_TAKEOVER = "human_takeover"
    RESOLVED = "resolved"
    CLOSED = "closed"
    OPTED_OUT = "opted_out"


class Lane(StrEnum):
    NEEDS_YOU = "needs_you"
    TALKING = "talking"
    BOOKED = "booked"
    CLOSED = "closed"


WAITING = (Status.AWAITING_CUSTOMER, Status.AWAITING_CONFIRMATION)
DESK = (Status.HUMAN_REVIEW, Status.HUMAN_TAKEOVER)
FINISHED = (Status.RESOLVED, Status.CLOSED, Status.OPTED_OUT)
ANSWERED = (Status.RESOLVED, Status.CLOSED)

BOOKED = ("reattempt", "address_update", "prepaid")
BOOKING_EVENTS = ("written_reattempt", "written_address", "written_payment-mode")
CLOSING_EVENTS = ("written_rto", "closed_politely", "closed_by_desk", "opted_out")


def lane_of(status: str, outcome: str | None) -> Lane:
    if status in DESK:
        return Lane.NEEDS_YOU
    if status in WAITING:
        return Lane.TALKING
    return Lane.BOOKED if outcome in BOOKED else Lane.CLOSED


def is_booked(status: str, outcome: str | None) -> bool:
    return status == Status.RESOLVED and outcome in BOOKED
