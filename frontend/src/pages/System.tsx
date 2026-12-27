import { CircleAlert, CircleCheck } from "lucide-react";
import type { Health } from "@/api";
import { PageTitle, Panel } from "@/components/Panel";
import { useLive } from "@/useLive";

const CHECKS = [
  ["unknown_writes", "Writes with an unknown outcome"],
  ["failed_writes", "Writes the TMS refused"],
  ["pending_opt_outs", "Opt outs not yet told to the TMS"],
  ["unsent_messages", "Messages waiting to be sent"],
] as const;

export function System() {
  const { data } = useLive<Health>("/api/ops/health", 10000);
  if (!data) return <p>Loading</p>;
  return (
    <>
      <PageTitle title="System" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {CHECKS.map(([key, title]) => {
          const count = data[key];
          const Icon = count ? CircleAlert : CircleCheck;
          return (
            <Panel key={key} title={title}>
              <p className="flex items-center gap-2 text-lg font-bold">
                <Icon aria-hidden="true" className={count ? "text-signal" : "text-good"} />
                {count ? `${count} need checking` : "All clear"}
              </p>
            </Panel>
          );
        })}
        <Panel title="Connections">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Channel</dt>
            <dd>{data.channel === "twilio" ? "Twilio" : "Web chat only"}</dd>
            <dt className="text-muted-foreground">Models</dt>
            <dd className="break-all">{data.model_providers.join(", ") || "Rules only"}</dd>
            <dt className="text-muted-foreground">Newest parcel</dt>
            <dd>{data.last_case_at ? new Date(data.last_case_at).toLocaleString() : "None yet"}</dd>
          </dl>
        </Panel>
      </div>
    </>
  );
}
