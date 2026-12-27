import { useEffect, useRef } from "react";
import type { Direction } from "@/api/types";
import { clock } from "@/domain/format";
import { eventName } from "@/domain/labels";
import { textLang, type Entry } from "@/domain/thread";
import { cn } from "@/lib/utils";

type Props = { entries: Entry[]; language: string; mine: Direction };

function Linked({ text }: { text: string }) {
  return text.split(/(https?:\/\/\S+)/).map((part, at) =>
    at % 2 ? (
      <a key={at} href={part} rel="noreferrer" target="_blank" className="break-all underline">
        {part}
      </a>
    ) : (
      part
    ),
  );
}

export function Transcript({ entries, language, mine }: Props) {
  const end = useRef<HTMLLIElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "nearest" });
  }, [entries.length]);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto" role="log" aria-label="Conversation" tabIndex={0}>
      <ol className="flex flex-col gap-3 p-4">
        {entries.map((entry, index) =>
          entry.type === "event" ? (
            <li key={index} className="self-center rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">
              <span>
                {eventName(entry.kind)}
                {entry.actor && ` by ${entry.actor}`}
              </span>{" "}
              <time dateTime={entry.at}>{clock(entry.at)}</time>
            </li>
          ) : (
            <li
              key={index}
              className={cn(
                "bubble rise max-w-[82%] rounded-2xl px-4 py-2.5 shadow-xs",
                entry.direction === mine
                  ? "self-end rounded-br-md bg-primary text-primary-foreground"
                  : "self-start rounded-bl-md border bg-card",
              )}
            >
              <p lang={textLang(entry.text, language)} className="break-words">
                <Linked text={entry.text} />
              </p>
              <time dateTime={entry.at} className="block text-right text-[0.7rem] opacity-80">
                {clock(entry.at)}
              </time>
            </li>
          ),
        )}
        <li ref={end} aria-hidden="true" />
      </ol>
    </div>
  );
}
