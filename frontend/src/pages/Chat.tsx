import { request, type ChatData } from "../api";
import { Composer } from "../components/Composer";
import { Transcript } from "../components/Transcript";
import { useLive } from "../useLive";
import { CHAT_WORDS, langTag, LANGUAGE_NAMES } from "../words";

export function Chat({ id }: { id: string }) {
  const path = `/api/chat/${id}`;
  const { data, error, run } = useLive<ChatData>(path);
  if (!data) {
    return <main className="signin">{error ? "This chat link is not valid." : "Loading"}</main>;
  }
  const post = (action: string, body: object) =>
    run(() => request<ChatData>(`${path}/${action}`, body));
  const send = (text: string) => post("messages", { text });
  const words = CHAT_WORDS[data.language] ?? CHAT_WORDS.en;
  return (
    <main className="phone" lang={langTag(data.language)}>
      <header>
        <div>
          <h1>{data.brand}</h1>
          <p>
            {words.parcel} {data.awb_tail}
          </p>
        </div>
        <select
          aria-label={words.pick}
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
      <button
        type="button"
        className="quiet stop"
        onClick={() => window.confirm(words.confirm) && send("STOP")}
      >
        {words.stop}
      </button>
      <Transcript messages={data.messages} language={data.language} mine="inbound" />
      {error && <p role="alert">{words.failed}</p>}
      <div className="chips">
        {data.suggestions.map((suggestion) => (
          <button key={suggestion} type="button" onClick={() => send(suggestion)}>
            {suggestion}
          </button>
        ))}
      </div>
      <Composer label={words.type} send={words.send} onSend={send} />
    </main>
  );
}
