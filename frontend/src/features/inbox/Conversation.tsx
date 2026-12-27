import { ArrowLeft, Link2 } from "lucide-react";
import { useState } from "react";
import type { Detail } from "@/api/types";
import { Avatar } from "@/components/shared/Avatar";
import { Composer } from "@/components/shared/Composer";
import { Transcript } from "@/components/shared/Transcript";
import { Button } from "@/components/ui/button";
import { LANGUAGES, REASONS } from "@/domain/labels";
import { thread } from "@/domain/thread";
import { Journey } from "./Journey";

export type Act = (action: string, body?: object) => Promise<boolean>;

function CopyLink({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(`${window.location.origin}/#/chat/${token}`);
    setCopied(true);
  }
  return (
    <Button variant="outline" onClick={copy}>
      <Link2 aria-hidden="true" />
      {copied ? "Link copied" : "Copy customer chat link"}
    </Button>
  );
}

export function Conversation({ parcel, act }: { parcel: Detail; act: Act }) {
  const mine = parcel.status === "human_takeover";
  return (
    <section aria-label="Chat" className="flex min-h-0 min-w-0 flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b bg-card px-4 py-3">
        <a href="#/inbox" aria-label="Back to parcels" className="grid size-11 place-items-center lg:hidden">
          <ArrowLeft aria-hidden="true" />
        </a>
        <Avatar name={parcel.brand} />
        <div className="min-w-0">
          <h2 className="font-bold">Parcel {parcel.awb_tail}</h2>
          <p className="text-sm text-muted-foreground">
            {parcel.brand} · {REASONS[parcel.reason_code] ?? parcel.reason_code} · {LANGUAGES[parcel.language] ?? parcel.language}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          {parcel.chat_token && <CopyLink token={parcel.chat_token} />}
          {mine && (
            <Button variant="outline" onClick={() => act("close")}>
              Close case
            </Button>
          )}
          <Button onClick={() => act(mine ? "resume" : "takeover")}>
            {mine ? "Hand back to the agent" : "Take over"}
          </Button>
        </div>
      </header>
      <Journey parcel={parcel} />
      <Transcript entries={thread(parcel.messages, parcel.timeline)} language={parcel.language} mine="outbound" />
      <div className="p-3">
        {mine ? (
          <Composer label="Reply to customer" onSend={(text) => act("messages", { text })} />
        ) : (
          <p className="rounded-2xl border border-dashed bg-card p-3 text-center text-sm text-muted-foreground">
            The agent is replying. Take over to type.
          </p>
        )}
      </div>
    </section>
  );
}
