import { useEffect, useRef } from "react";
import type { Message } from "../api";
import { textLang } from "../words";

type Props = { messages: Message[]; language: string; mine: Message["direction"] };

export function Transcript({ messages, language, mine }: Props) {
  const end = useRef<HTMLLIElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "nearest" });
  }, [messages.length]);
  return (
    <div className="scroll" role="log" aria-label="Conversation" tabIndex={0}>
      <ol className="transcript">
        {messages.map((message, index) => (
          <li key={index} className={message.direction === mine ? "bubble mine" : "bubble"}>
            <p lang={textLang(message.text, language)}>
              {message.text.split(/(https?:\/\/\S+)/).map((part, at) =>
                at % 2 ? (
                  <a key={at} href={part} rel="noreferrer" target="_blank">
                    {part}
                  </a>
                ) : (
                  part
                ),
              )}
            </p>
            <time dateTime={message.at}>
              {new Date(message.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </time>
          </li>
        ))}
        <li ref={end} aria-hidden="true" />
      </ol>
    </div>
  );
}
