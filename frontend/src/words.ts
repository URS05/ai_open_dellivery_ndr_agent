export const REASONS: Record<string, string> = {
  CUSTOMER_NOT_REACHABLE: "Could not reach them",
  ADDRESS_ISSUE: "Address problem",
  FUTURE_DELIVERY_REQUESTED: "Asked for later",
  CUSTOMER_REFUSED: "Refused at the door",
  COD_NOT_READY: "Cash not ready",
};

export const LANGUAGES: Record<string, string> = {
  en: "English",
  hinglish: "Hinglish",
  hi: "Hindi",
  ta: "Tamil",
};

export const langTag = (language: string) => (language === "hinglish" ? "hi-Latn" : language);

export function textLang(text: string, language: string) {
  if (/\p{Script=Tamil}/u.test(text)) return "ta";
  if (/\p{Script=Devanagari}/u.test(text)) return "hi";
  return language === "hinglish" && !text.startsWith("Hello") ? "hi-Latn" : "en";
}

export function waiting(since: string, now = Date.now()) {
  const minutes = Math.max(0, Math.round((now - Date.parse(since)) / 60000));
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  return `${Math.floor(minutes / 1440)} days`;
}

export const CHAT_WORDS: Record<string, Record<string, string>> = {
  en: {
    pick: "Language",
    parcel: "Parcel ending",
    stop: "Stop messages",
    confirm: "Stop all messages about deliveries?",
    type: "Type a message",
    send: "Send",
    failed: "Not sent. Please try again.",
  },
  hinglish: {
    pick: "Bhasha",
    parcel: "Parcel ke aakhri ank",
    stop: "Message band karein",
    confirm: "Delivery ke saare message band karein?",
    type: "Message likhein",
    send: "Bhejein",
    failed: "Message nahi gaya. Dobara koshish karein.",
  },
  hi: {
    pick: "भाषा",
    parcel: "पार्सल के आखिरी अंक",
    stop: "संदेश बंद करें",
    confirm: "डिलीवरी के सभी संदेश बंद करें?",
    type: "संदेश लिखें",
    send: "भेजें",
    failed: "संदेश नहीं गया। दोबारा कोशिश करें।",
  },
  ta: {
    pick: "மொழி",
    parcel: "பார்சல் இறுதி எண்கள்",
    stop: "செய்திகளை நிறுத்து",
    confirm: "டெலிவரி செய்திகள் அனைத்தையும் நிறுத்தவா?",
    type: "செய்தியை எழுதவும்",
    send: "அனுப்பு",
    failed: "செய்தி செல்லவில்லை. மீண்டும் முயற்சிக்கவும்.",
  },
};

export const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  hinglish: "Hinglish",
  hi: "हिन्दी",
  ta: "தமிழ்",
};
