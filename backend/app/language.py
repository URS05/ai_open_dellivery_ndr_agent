import re
import unicodedata
from dataclasses import dataclass
from datetime import date, timedelta

SLOTS = ("morning", "afternoon", "evening")


def pattern(*words: str) -> re.Pattern:
    return re.compile("|".join(rf"(?<![a-z]){w}(?![a-z])" if w.isascii() else w for w in words))


INTENTS = {
    "stop": pattern(
        r"^\W*(?:(?:please|pls|plz|ok|okay|bas|no|just|kindly)\W+)*stop\b(?! wasting| by)",
        r"stop (karo|kar do|kijiye)",
        "स्टॉप",
        "unsubscribe",
        r"(do not|don't|dont) (message|text|contact)",
        "stop (messaging|texting|sending)",
        r"(message|msg) (mat|band) (karo|bhejo|karna)",
        "मैसेज (मत|बंद)",
        "संदेश (मत|बंद)",
        "செய்தி அனுப்பாதீர்கள்",
        "நிறுத்துங்கள்",
    ),
    "abuse": pattern(
        "idiots?",
        "useless",
        "stupid",
        "pagal",
        "bewakoof log",
        "bakwas",
        "पागल",
        "बेकार",
        "बकवास",
        "பயனற்ற",
        "முட்டாள்",
        "bekaar ho",
        "worst company",
        "go to hell",
        "dimaag mat",
        r"baar baar (message|call)",
    ),
    "discount": pattern(
        "discounts?",
        "refund",
        "cashback",
        "coupon",
        "free delivery",
        "offer do",
        "छूट",
        "रिफंड",
        "डिस्काउंट",
        "தள்ளுபடி",
    ),
    "refusal": pattern(
        "cancel",
        "never ordered",
        "(don't|dont|do not) want",
        "not interested",
        "return it",
        "take it back",
        "no longer need",
        "nahi chahiye",
        "order (hi )?nahi",
        "wapas (le|bhej|kar)",
        "नहीं चाहिए",
        "ऑर्डर (ही )?नहीं",
        "वापस (ले|भेज|कर)",
        "रद्द",
        "கேன்சல்",
        "ரத்து",
        "வேண்டாம்",
        "ஆர்டர் செய்யவில்லை",
    ),
    "prepaid": pattern(
        "online",
        "upi",
        "prepaid",
        "pay ?now",
        "payment link",
        "gpay",
        "phonepe",
        "paytm",
        "card se",
        "ऑनलाइन",
        "यूपीआई",
        "ஆன்லைன",
    ),
    "yes": pattern(
        "yes",
        "yeah",
        "yep",
        "ok(ay)?",
        "sure",
        "correct",
        "confirm(ed)?",
        "haan?",
        "ha ji",
        "sahi",
        "theek hai",
        "thik hai",
        "हाँ",
        "हां",
        "सही",
        "ठीक",
        "ஆம்",
        "ஆமாம்",
        "சரி",
    ),
    "no": pattern("no", "nope", "wrong", "nahi", "galat", "नहीं", "गलत", "இல்லை", "தவறு"),
}

SLOT_WORDS = {
    "morning": pattern("morning", "subah", "सुबह", "காலை"),
    "afternoon": pattern("afternoon", "dopahar", "dopehar", "दोपहर", "மதியம்", "பிற்பகல்"),
    "evening": pattern("evening", "shaam", "sham ko", "शाम", "மாலை"),
}

DAY_OFFSETS = (
    (2, pattern("day after tomorrow", "day after", "parso", "परसों", "நாளை மறுநாள்", "நாளன்னிக்கு")),
    (1, pattern("tomorrow", "kal", "कल", "நாளை(?!க்கு மறுநாள்)")),
    (0, pattern("today", "aaj", "आज", "இன்று", "இன்னைக்கு")),
)

WEEKDAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")

HINGLISH = pattern(
    "hai",
    "haan",
    "nahi",
    "kal",
    "parso",
    "karo",
    "karna",
    "kar",
    "mera",
    "mujhe",
    "tha",
    "chahiye",
    "bhej",
    "bhejo",
    "kyun",
    "kya",
    "lunga",
    "aaj",
    "subah",
    "shaam",
    "ghar",
    "aana",
    "abhi",
    "wapas",
    "mat",
    "dopahar",
)

AGREEMENT = set(
    "yes yeah yep yup ok okay sure correct confirm confirmed haan han haa ha theek thik sahi "
    "हाँ हां सही ठीक ஆம் ஆமாம் சரி".split()
)
FILLERS = set(
    "please pls plz book it do go ahead that that's thats is right fine thanks thank you ji hai "
    "kar karo de dijiye जी है कर करो दें दीजिए".split()
)

NEGATED = re.compile(
    r"(do not|don't|dont|not to) (cancel|return)( it)?|(cancel|return|wapas) (mat|nahi)\b"
    r"|(कैंसल|रद्द) (मत|नहीं)"
)

LANGUAGE_REQUESTS = {
    "en": pattern("english", "अंग्रेज़ी", "ஆங்கிலம்"),
    "hinglish": pattern("hinglish"),
    "hi": pattern("hindi", "हिंदी", "हिन्दी"),
    "ta": pattern("tamil", "தமிழ்"),
}

LANDMARK = re.compile(
    r"(?:\bnear\b|\bopposite\b|\bbehind\b|\bnext to\b|landmark\s*(?:is|:)?)\s*(?P<after>[^,.।]+)"
    r"|(?P<before>[^,.।]+?)\s*(?:ke paas|के पास|के सामने|அருகில்|பக்கத்தில்)",
    re.IGNORECASE,
)

PINCODE = re.compile(r"(?<!\d)\d{6}(?!\d)")

PINCODE_TEXT = re.compile(
    r"(?:\b(?:pin ?code|pin)\b|पिन ?कोड|பின்கோடு)\s*(?:is\b)?\s*[:\-]?\s*\d*"
    r"|(?<=,)\s*\d{4,8}(?=\s*(?:,|$))",
    re.IGNORECASE,
)

ADDRESS_LEAD = re.compile(
    r"^(?:.*?(?:it is|correct address is|address is|address:|सही पता|पता|முகவரி)\s*[:\-]?\s*)",
    re.IGNORECASE,
)


@dataclass
class Reading:
    language: str | None
    intents: set[str]
    day: date | None
    slot: str | None
    pincode: str | None
    line1: str | None
    landmark: str | None
    question: bool
    wants: str | None
    asked_model: bool = False


def normalise(text: str) -> str:
    text = unicodedata.normalize("NFC", text).replace("\u2019", "'").strip()
    return "".join(str(unicodedata.decimal(c)) if c.isdecimal() else c for c in text)


def detect_language(text: str) -> str | None:
    if re.search(r"[\u0B80-\u0BFF]", text):
        return "ta"
    if re.search(r"[\u0900-\u097F]", text):
        return "hi"
    if HINGLISH.search(text.lower()):
        return "hinglish"
    return "en" if len(re.findall(r"[a-z]{2,}", text.lower())) > 2 else None


def find_day(text: str, today: date) -> date | None:
    for offset, words in DAY_OFFSETS:
        if words.search(text):
            return today + timedelta(offset)
    if match := re.search(r"(?<!\d)(\d) ?(?:days?|din|दिन|நாள்)", text):
        return today + timedelta(int(match[1]))
    for index, name in enumerate(WEEKDAYS):
        if name in text:
            return today + timedelta((index - today.weekday()) % 7)
    return None


def find_address(text: str) -> tuple[str | None, str | None]:
    sentences = re.split(r"(?<=[.।!?])\s+", text)
    address = " ".join(s for s in sentences if re.search(r"\d", s))
    address = ADDRESS_LEAD.sub("", PINCODE.sub("", PINCODE_TEXT.sub("", address)))
    landmark, parts = None, []
    for part in (p.strip(" .।-") for p in address.split(",")):
        if match := LANDMARK.search(part):
            landmark = (match["after"] or match["before"]).strip()
            part = part[: match.start()].strip()
        if part:
            parts.append(part)
    line1 = ", ".join(parts)
    return (line1 if re.search(r"\d", line1) else None), landmark


def affirms(text: str) -> bool:
    clean = normalise(text).lower()
    words = [word.strip(".,!।-") for word in clean.split()]
    words = [part for word in words for part in word.split(",") if part]
    agreed = set(words) & AGREEMENT
    return "?" not in clean and bool(agreed) and set(words) <= AGREEMENT | FILLERS


def requested_language(text: str) -> str | None:
    if len(text.split()) > 6 or re.search(r"\d", text):
        return None
    return next((name for name, words in LANGUAGE_REQUESTS.items() if words.search(text)), None)


def read(text: str, today: date) -> Reading:
    clean = normalise(text)
    lower = clean.lower()
    pincode = PINCODE.search(clean)
    line1, landmark = find_address(clean)
    intents = {name for name, words in INTENTS.items() if words.search(lower)}
    if not INTENTS["refusal"].search(NEGATED.sub("", lower)):
        intents.discard("refusal")
    return Reading(
        language=detect_language(clean),
        intents=intents,
        day=find_day(lower, today),
        slot=next((s for s, words in SLOT_WORDS.items() if words.search(lower)), None),
        pincode=pincode[0] if pincode else None,
        line1=line1,
        landmark=landmark,
        question=clean.endswith("?"),
        wants=requested_language(lower),
    )
