import { Bot, CircleAlert, CircleCheck, Radio } from "lucide-react";
import { paths } from "@/api/endpoints";
import type { Health } from "@/api/types";
import { Page, Panel } from "@/components/shared/Panel";
import { useLive } from "@/hooks/useLive";
import { cn } from "@/lib/utils";

const CHECKS = [
  ["unknown_writes", "Writes with an unknown outcome"],
  ["failed_writes", "Writes the TMS refused"],
  ["pending_opt_outs", "Opt outs not yet told to the TMS"],
  ["unsent_messages", "Messages waiting to be sent"],
] as const;

export function System() {
  const { data } = useLive<Health>(paths.health, 10000);
  return (
    <Page title="System" hint="What needs a person to look.">
      {!data ? (
        <p>Loading</p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {CHECKS.map(([key, title]) => {
              const count = data[key];
              const Icon = count ? CircleAlert : CircleCheck;
              return (
                <Panel key={key} title={title}>
                  <p className={cn("mt-auto flex items-center gap-2 text-xl font-extrabold", count ? "text-signal" : "text-good")}>
                    <Icon aria-hidden="true" />
                    {count ? `${count} need checking` : "All clear"}
                  </p>
                </Panel>
              );
            })}
          </div>
          <Panel title="Connections">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Radio aria-hidden="true" className="size-4" /> Channel
                </dt>
                <dd className="font-semibold">{data.channel === "twilio" ? "Twilio" : "Web chat only"}</dd>
              </div>
              <div>
                <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Bot aria-hidden="true" className="size-4" /> Models
                </dt>
                <dd className="font-semibold break-words">{data.model_providers.join(", ") || "Rules only"}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Newest parcel</dt>
                <dd className="font-semibold">
                  {data.last_case_at ? new Date(data.last_case_at).toLocaleString() : "None yet"}
                </dd>
              </div>
            </dl>
          </Panel>
        </>
      )}
    </Page>
  );
}
