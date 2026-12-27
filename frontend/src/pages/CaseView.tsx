import { useState } from "react";
import { request, type Detail } from "../api";
import { Composer } from "../components/Composer";
import { History } from "../components/History";
import { ShippingLabel } from "../components/ShippingLabel";
import { SignIn } from "../components/SignIn";
import { Transcript } from "../components/Transcript";
import { useLive } from "../useLive";

export function CaseView({ id }: { id: string }) {
  const path = `/api/ops/cases/${id}`;
  const { data, error, refresh, run } = useLive<Detail>(path);
  const [copied, setCopied] = useState(false);
  if (error?.status === 401) return <SignIn onDone={refresh} />;
  if (!data) {
    return <main className="signin">{error ? "Parcel not found." : "Loading parcel"}</main>;
  }
  const mine = data.status === "human_takeover";
  const act = (action: string, text?: string) =>
    run(() => request<Detail>(`${path}/${action}`, text ? { text } : undefined, "POST"));
  async function copyLink() {
    await navigator.clipboard.writeText(`${window.location.origin}/#/chat/${data?.chat_token}`);
    setCopied(true);
  }
  return (
    <main>
      <header className="top">
        <a href="#/">Back to the board</a>
        <h1>Parcel {data.awb_tail}</h1>
        <div className="actions">
          <button type="button" className="quiet" onClick={copyLink}>
            {copied ? "Link copied" : "Copy customer chat link"}
          </button>
          {mine && (
            <button type="button" className="quiet" onClick={() => act("close")}>
              Close case
            </button>
          )}
          <button type="button" onClick={() => act(mine ? "resume" : "takeover")}>
            {mine ? "Hand back to the agent" : "Take over"}
          </button>
        </div>
      </header>
      {error && <p role="alert">That did not work. Refresh and try again.</p>}
      <div className="workspace">
        <section className="talk" aria-label="Chat">
          <Transcript messages={data.messages} language={data.language} mine="outbound" />
          {mine ? (
            <Composer label="Reply to customer" onSend={(text) => act("messages", text)} />
          ) : (
            <p className="hint">The agent is replying. Take over to type.</p>
          )}
        </section>
        <div>
          <ShippingLabel parcel={data} />
          <History events={data.timeline ?? []} />
        </div>
      </div>
    </main>
  );
}
