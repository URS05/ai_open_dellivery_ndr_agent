import { ArrowRight } from "lucide-react";
import { paths } from "@/api/endpoints";
import type { Person, Report, Summary } from "@/api/types";
import { Page, Panel } from "@/components/shared/Panel";
import { ReasonBars } from "@/components/shared/ReasonBars";
import { Trend } from "@/components/shared/Trend";
import { Button } from "@/components/ui/button";
import { greeting } from "@/domain/format";
import { useLive } from "@/hooks/useLive";
import { Attention } from "./Attention";
import { Numbers } from "./Numbers";
import { Pipeline } from "./Pipeline";

export default function Overview({ me }: { me: Person }) {
  const cases = useLive<Summary[]>(paths.cases).data ?? [];
  const week = useLive<Report>(paths.analytics(7), 15000).data;
  return (
    <Page
      title={`${greeting()}, ${me.name.split(" ")[0]}`}
      hint="Every failed delivery, live."
      actions={
        <Button asChild>
          <a href="#/inbox">
            Open inbox
            <ArrowRight aria-hidden="true" />
          </a>
        </Button>
      }
    >
      <Numbers />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title="This week" hint="Parcels by day, Indian time" className="xl:col-span-2">
          {week && <Trend days={week.daily} />}
        </Panel>
        <Pipeline cases={cases} />
        <Attention cases={cases} />
        <Panel title="Why deliveries fail" hint="Last 7 days">
          {week && <ReasonBars reasons={week.reasons} />}
        </Panel>
      </div>
    </Page>
  );
}
