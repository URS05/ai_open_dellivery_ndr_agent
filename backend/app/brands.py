import json
import re
from pathlib import Path
from typing import Literal, get_args

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.config import get_settings

Language = Literal["en", "hinglish", "hi", "ta"]
Action = Literal["reattempt", "address", "payment-mode", "rto"]

PROMISES = re.compile(
    r"discount|refund|free|cashback|offer|muft|छूट|रिफंड|मुफ्त|தள்ளுபடி|இலவச|[{}]", re.IGNORECASE
)


class Policy(BaseModel):
    model_config = ConfigDict(extra="forbid")

    languages: list[Language] = Field(
        default_factory=lambda: list(get_args(Language)), min_length=1
    )
    actions: list[Action] = Field(default_factory=lambda: list(get_args(Action)))
    messages: dict[Language, dict[str, str]] = Field(default_factory=dict)
    voice: bool = False

    def wording(self, language: str) -> dict[str, str]:
        return next((texts for name, texts in self.messages.items() if name == language), {})

    @field_validator("messages")
    @classmethod
    def safe_wording(cls, value):
        for replies in value.values():
            for key, text in replies.items():
                if not (key == "reminder" or key.startswith("open_")):
                    raise ValueError("Only greetings and reminders can be reworded")
                if "STOP" not in text or PROMISES.search(text):
                    raise ValueError("Wording must offer STOP and promise nothing")
        return value


def load() -> dict[str, Policy]:
    path = get_settings().brand_policy_file
    if not path:
        return {}
    return {name: Policy(**rules) for name, rules in json.loads(Path(path).read_text()).items()}


def policy(brand: str) -> Policy:
    return load().get(brand) or Policy()
