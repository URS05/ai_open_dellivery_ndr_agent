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
