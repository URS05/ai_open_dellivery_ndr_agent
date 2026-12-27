import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { request, type Detail, type Person } from "@/api";
import { ActionPanel } from "@/components/ActionPanel";
import { Assignment } from "@/components/Assignment";
import { Composer } from "@/components/Composer";
import { History } from "@/components/History";
import { PageTitle } from "@/components/Panel";
import { Progress } from "@/components/Progress";
import { ShippingLabel } from "@/components/ShippingLabel";
import { Transcript } from "@/components/Transcript";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useLive } from "@/useLive";

export function CaseView({ id, me }: { id: string; me: Person }) {
  const path = `/api/ops/cases/${id}`;
  const { data, error, run } = useLive<Detail>(path);
  const [copied, setCopied] = useState(false);
  if (!data) return <p>{error ? "Parcel not found." : "Loading parcel"}</p>;
  const mine = data.status === "human_takeover";
  const act = (action: string, body?: object) =>
    run(() => request<Detail>(`${path}/${action}`, body, "POST"));
  async function copyLink() {
    await navigator.clipboard.writeText(`${window.location.origin}/#/chat/${data?.chat_token}`);
    setCopied(true);
  }
  return (
    <>
      <a href="#/" className="flex min-h-11 w-fit items-center gap-1 text-sm underline">
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to the board
      </a>
      <PageTitle title={`Parcel ${data.awb_tail}`}>
        <div className="flex flex-wrap gap-2">
          {data.chat_token && (
            <Button variant="outline" onClick={copyLink}>
              {copied ? "Link copied" : "Copy customer chat link"}
            </Button>
          )}
          {mine && (
            <Button variant="outline" onClick={() => act("close")}>
              Close case
            </Button>
          )}
          <Button onClick={() => act(mine ? "resume" : "takeover")}>
            {mine ? "Hand back to the agent" : "Take over"}
          </Button>
        </div>
      </PageTitle>
      {error && (
        <p role="alert" className="text-destructive">
          That did not work. Check the details and try again.
        </p>
      )}
      <Progress parcel={data} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 xl:grid-cols-[1fr_1.5fr_1fr]">
        <div className="flex min-w-0 flex-col gap-4">
          <ShippingLabel parcel={data} />
          <Assignment parcel={data} me={me} onAssign={(email) => act("assign", { email })} />
        </div>
        <section aria-label="Chat" className="min-w-0">
          <Card className="h-[34rem] gap-3 p-4">
            <Transcript messages={data.messages} language={data.language} mine="outbound" />
            {mine ? (
              <Composer label="Reply to customer" onSend={(text) => act("messages", { text })} />
            ) : (
              <p className="text-sm text-muted-foreground">The agent is replying. Take over to type.</p>
            )}
          </Card>
        </section>
        <div className="flex min-w-0 flex-col gap-4">
          {mine && me.role !== "operator" && <ActionPanel onRun={(body) => act("action", body)} />}
          <History events={data.timeline ?? []} />
        </div>
      </div>
    </>
  );
}
