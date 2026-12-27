import type { Message, TimelineEvent } from "@/api/types";

export type Entry = ({ type: "message" } & Message) | ({ type: "event" } & TimelineEvent);

export function thread(messages: Message[], events: TimelineEvent[] = []): Entry[] {
  const entries: Entry[] = [
    ...messages.map((message) => ({ type: "message" as const, ...message })),
    ...events.map((event) => ({ type: "event" as const, ...event })),
  ];
  return entries.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

export function textLang(text: string, language: string) {
  if (/\p{Script=Tamil}/u.test(text)) return "ta";
  if (/\p{Script=Devanagari}/u.test(text)) return "hi";
  return language === "hinglish" && !text.startsWith("Hello") ? "hi-Latn" : "en";
}

export const langTag = (language: string) => (language === "hinglish" ? "hi-Latn" : language);
