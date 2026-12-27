import { Package } from "lucide-react";
import { request, type ChatData } from "@/api";
import { Composer } from "@/components/Composer";
import { Transcript } from "@/components/Transcript";
import { Button } from "@/components/ui/button";
import { useLive } from "@/useLive";
import { CHAT_WORDS, langTag, LANGUAGE_NAMES } from "@/words";

export function Chat({ id }: { id: string }) {
  const path = `/api/chat/${id}`;
  const { data, error, run } = useLive<ChatData>(path);
  if (!data) {
    return <main className="p-8 text-center">{error ? "This chat link is not valid." : "Loading"}</main>;
  }
  const post = (action: string, body: object) =>
    run(() => request<ChatData>(`${path}/${action}`, body));
  const send = (text: string) => post("messages", { text });
  const words = CHAT_WORDS[data.language] ?? CHAT_WORDS.en;
  return (
    <main
      lang={langTag(data.language)}
      className="mx-auto flex h-dvh max-w-md flex-col gap-3 bg-card p-3 sm:my-4 sm:h-[calc(100dvh-2rem)] sm:rounded-3xl sm:border sm:shadow-xl"
    >
      <header className="flex items-center gap-3 rounded-2xl bg-primary p-3 text-primary-foreground">
        <span aria-hidden="true" className="grid size-10 place-items-center rounded-full bg-white/15">
          <Package className="size-5" />
        </span>
        <div className="min-w-0">
          <h1 className="font-bold">{data.brand}</h1>
          <p className="text-xs">
            {words.parcel} {data.awb_tail}
          </p>
        </div>
        <select
          aria-label={words.pick}
          className="ml-auto text-foreground"
          value={data.language}
          onChange={(event) => post("language", { language: event.target.value })}
        >
          {(data.languages ?? Object.keys(LANGUAGE_NAMES)).map((code) => (
            <option key={code} value={code} lang={langTag(code)}>
              {LANGUAGE_NAMES[code]}
            </option>
          ))}
        </select>
      </header>
      <Button
        variant="ghost"
        size="sm"
        className="self-end underline"
        onClick={() => window.confirm(words.confirm) && send("STOP")}
      >
        {words.stop}
      </Button>
      <Transcript messages={data.messages} language={data.language} mine="inbound" />
      {error && (
        <p role="alert" className="text-destructive">
          {words.failed}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {data.suggestions.map((suggestion) => (
          <Button key={suggestion} variant="outline" className="rounded-full" onClick={() => send(suggestion)}>
            {suggestion}
          </Button>
        ))}
      </div>
      <Composer label={words.type} send={words.send} onSend={send} />
    </main>
  );
}
