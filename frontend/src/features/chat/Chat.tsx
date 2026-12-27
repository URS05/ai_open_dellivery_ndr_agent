import { chatAction, paths } from "@/api/endpoints";
import type { ChatData } from "@/api/types";
import { Avatar } from "@/components/shared/Avatar";
import { Composer } from "@/components/shared/Composer";
import { Transcript } from "@/components/shared/Transcript";
import { Button } from "@/components/ui/button";
import { LANGUAGES } from "@/domain/labels";
import { langTag, thread } from "@/domain/thread";
import { useLive } from "@/hooks/useLive";
import { CHAT_WORDS, LANGUAGE_NAMES } from "./words";

export function Chat({ token }: { token: string }) {
  const { data, error, run } = useLive<ChatData>(paths.chat(token));
  if (!data) {
    return <main className="p-8 text-center">{error ? "This chat link is not valid." : "Loading"}</main>;
  }
  const send = (text: string) => run(() => chatAction(token, "messages", { text }));
  const words = CHAT_WORDS[data.language] ?? CHAT_WORDS.en;
  return (
    <main
      lang={langTag(data.language)}
      className="mx-auto flex h-dvh max-w-md flex-col bg-background sm:my-4 sm:h-[calc(100dvh-2rem)] sm:overflow-hidden sm:rounded-[2rem] sm:border sm:shadow-2xl"
    >
      <header className="flex items-center gap-3 bg-sidebar p-4 text-white">
        <Avatar name={data.brand} />
        <div className="min-w-0">
          <h1 className="font-bold">{data.brand}</h1>
          <p className="text-xs text-white/80">
            {words.parcel} {data.awb_tail}
          </p>
        </div>
        <select
          aria-label={words.pick}
          className="ml-auto text-foreground"
          value={data.language}
          onChange={(event) => run(() => chatAction(token, "language", { language: event.target.value }))}
        >
          {(data.languages ?? Object.keys(LANGUAGES)).map((code) => (
            <option key={code} value={code} lang={langTag(code)}>
              {LANGUAGE_NAMES[code]}
            </option>
          ))}
        </select>
      </header>
      <Button
        variant="ghost"
        size="sm"
        className="self-end text-muted-foreground underline"
        onClick={() => window.confirm(words.confirm) && send("STOP")}
      >
        {words.stop}
      </Button>
      <Transcript entries={thread(data.messages)} language={data.language} mine="inbound" />
      <div className="flex flex-col gap-2 p-3">
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {words.failed}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {data.suggestions.map((suggestion) => (
            <Button key={suggestion} variant="outline" className="rounded-full border-primary text-primary" onClick={() => send(suggestion)}>
              {suggestion}
            </Button>
          ))}
        </div>
        <Composer label={words.type} send={words.send} onSend={send} />
      </div>
    </main>
  );
}
