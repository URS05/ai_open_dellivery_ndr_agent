import { request, type ChatData } from "../api";
import { Composer } from "../components/Composer";
import { Transcript } from "../components/Transcript";
import { useLive } from "../useLive";
import { langTag } from "../words";

export function Chat({ id }: { id: string }) {
  const path = `/api/chat/${id}`;
  const { data, error, run } = useLive<ChatData>(path);
  if (!data) {
    return <main className="signin">{error ? "This chat link is not valid." : "Loading"}</main>;
  }
  const send = (text: string) => run(() => request<ChatData>(`${path}/messages`, text));
  return (
    <main className="phone">
      <header>
        <div>
          <h1>{data.brand} delivery</h1>
          <p>Parcel ending {data.awb_tail}</p>
        </div>
        <button
          type="button"
          className="quiet"
          onClick={() => window.confirm("Stop all messages about deliveries?") && send("STOP")}
        >
          Stop messages
        </button>
      </header>
      <Transcript messages={data.messages} language={data.language} mine="inbound" />
      {error && <p role="alert">Not sent. Please try again.</p>}
      <div className="chips" lang={langTag(data.language)}>
        {data.suggestions.map((suggestion) => (
          <button key={suggestion} type="button" onClick={() => send(suggestion)}>
            {suggestion}
          </button>
        ))}
      </div>
      <Composer label="Type a message" onSend={send} />
    </main>
  );
}
