import { useEffect, useRef } from "react";
import type { Message } from "@/api";
import { cn } from "@/lib/utils";
import { textLang } from "@/words";

type Props = { messages: Message[]; language: string; mine: Message["direction"] };

export function Transcript({ messages, language, mine }: Props) {
  const end = useRef<HTMLLIElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "nearest" });
  }, [messages.length]);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto" role="log" aria-label="Conversation" tabIndex={0}>
      <ol className="flex flex-col gap-2 p-1">
        {messages.map((message, index) => (
          <li
            key={index}
            className={cn(
              "bubble rise max-w-[85%] rounded-2xl px-3 py-2",
              message.direction === mine ? "self-end rounded-br-sm bg-primary text-primary-foreground" : "self-start rounded-bl-sm bg-muted",
            )}
          >
            <p lang={textLang(message.text, language)} className="break-words">
              {message.text.split(/(https?:\/\/\S+)/).map((part, at) =>
                at % 2 ? (
                  <a key={at} href={part} rel="noreferrer" target="_blank" className="break-all underline">
                    {part}
                  </a>
                ) : (
                  part
                ),
              )}
            </p>
            <time dateTime={message.at} className="block text-right text-xs opacity-80">
              {new Date(message.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </time>
          </li>
        ))}
        <li ref={end} aria-hidden="true" />
      </ol>
    </div>
  );
}
