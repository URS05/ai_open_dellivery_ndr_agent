import json
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.config import get_settings

Language = Literal["en", "hinglish", "hi", "ta"]
Action = Literal["reattempt", "address", "payment-mode", "rto"]


class Policy(BaseModel):
    model_config = ConfigDict(extra="forbid")

    languages: list[Language] = Field(default_factory=lambda: list(Language.__args__), min_length=1)
    actions: list[Action] = Field(default_factory=lambda: list(Action.__args__))


def load() -> dict[str, Policy]:
    path = get_settings().brand_policy_file
    if not path:
        return {}
    return {name: Policy(**rules) for name, rules in json.loads(Path(path).read_text()).items()}


def policy(brand: str) -> Policy:
    return load().get(brand) or Policy()
