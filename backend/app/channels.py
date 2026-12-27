import base64
import hashlib
import hmac
import re
from xml.sax.saxutils import escape

import httpx

from app.config import get_settings
from app.security import digest

API = "https://api.twilio.com/2010-04-01/Accounts"
VOICES = {"en": "en-IN", "hinglish": "hi-IN", "hi": "hi-IN", "ta": "ta-IN"}
http = httpx.Client(timeout=15)


class ChannelError(Exception):
    pass


def enabled() -> bool:
    settings = get_settings()
    return bool(settings.twilio_account_sid and settings.twilio_auth_token and settings.twilio_from)


def local_number(phone: str) -> str:
    return re.sub(r"\D", "", phone)[-10:]


def contact_key(phone: str) -> str:
    return digest(local_number(phone))


def auth_token() -> str:
    token = get_settings().twilio_auth_token
    return token.get_secret_value() if token else ""


def _post(resource: str, to: str, sender: str, **fields) -> None:
    settings = get_settings()
    try:
        response = http.post(
            f"{API}/{settings.twilio_account_sid}/{resource}.json",
            auth=(settings.twilio_account_sid, auth_token()),
            data={"To": to, "From": sender, **fields},
        )
        response.raise_for_status()
    except httpx.HTTPError as error:
        raise ChannelError(type(error).__name__) from error


def send(phone: str, text: str) -> None:
    sender = get_settings().twilio_from
    prefix = "whatsapp:" if sender.startswith("whatsapp:") else ""
    _post("Messages", f"{prefix}+91{local_number(phone)}", sender, Body=text)


def call(phone: str, text: str, language: str) -> None:
    sender = get_settings().twilio_from.removeprefix("whatsapp:")
    twiml = f'<Response><Say language="{VOICES[language]}">{escape(text)}</Say></Response>'
    _post("Calls", f"+91{local_number(phone)}", sender, Twiml=twiml)


def signed(signature: str, path: str, form: dict[str, str]) -> bool:
    token = auth_token().encode()
    payload = get_settings().public_url + path + "".join(k + form[k] for k in sorted(form))
    expected = base64.b64encode(hmac.new(token, payload.encode(), hashlib.sha1).digest())
    return hmac.compare_digest(expected, signature.encode())
