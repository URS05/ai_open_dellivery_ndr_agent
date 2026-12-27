import { useState } from "react";
import type { Summary } from "@/api";
import { Countdown } from "@/components/Countdown";
import { Filters, matches, NO_FILTER } from "@/components/Filters";
import { Numbers } from "@/components/Numbers";
import { PageTitle } from "@/components/Panel";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useLive } from "@/useLive";
import { LANGUAGES, REASONS } from "@/words";

const LANES: [Summary["lane"], string, string, string][] = [
  ["needs_you", "Needs you", "Nobody is waiting on the desk.", "bg-signal"],
  ["talking", "Talking", "No open chats.", "bg-wait"],
  ["booked", "Rescue booked", "Booked rescues land here. They count once delivered.", "bg-good"],
  ["closed", "Closed", "Returns, opt outs and polite closes.", "bg-foreground/40"],
];

function Tag({ parcel }: { parcel: Summary }) {
  const open = parcel.lane === "needs_you" || parcel.lane === "talking";
  return (
    <li className="rise">
      <a
        href={`#/case/${parcel.id}`}
        className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-1 rounded-xl border bg-card p-3 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
      >
        <strong className="font-mono text-xl">{parcel.awb_tail}</strong>
        <span className="font-semibold">₹{parcel.cod_amount}</span>
        <span className="col-span-2 text-sm">{REASONS[parcel.reason_code] ?? parcel.reason_code}</span>
        <span className="col-span-2 flex flex-wrap gap-1">
          <Badge variant="secondary">{parcel.brand}</Badge>
          <Badge variant="outline">{LANGUAGES[parcel.language] ?? parcel.language}</Badge>
          {parcel.assignee && <Badge variant="outline">{parcel.assignee.split("@")[0]}</Badge>}
        </span>
        {open && <Countdown since={parcel.opened_at} />}
      </a>
    </li>
  );
}

export function Board() {
  const { data, error } = useLive<Summary[]>("/api/ops/cases");
  const [filter, setFilter] = useState(NO_FILTER);
  const waiting = data?.filter((p) => p.lane === "needs_you").length;
  return (
    <>
      <PageTitle title="Rescue board">
        <p role="status" className="text-sm text-muted-foreground">
          {error
            ? "Cannot reach the server. Retrying."
            : data
              ? `${waiting} waiting on you, ${data.length} parcels shown`
              : "Loading parcels"}
        </p>
      </PageTitle>
      {data && <Numbers />}
      <Filters value={filter} onChange={setFilter} />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] items-start gap-4">
        {LANES.map(([lane, title, empty, dot]) => {
          const parcels =
            data?.filter((parcel) => parcel.lane === lane && matches(parcel, filter)) ?? [];
          return (
            <section key={lane} className="rounded-2xl bg-muted p-3" aria-labelledby={lane}>
              <h2 id={lane} className="mb-3 flex items-center gap-2 font-semibold">
                <span aria-hidden="true" className={cn("size-2.5 rounded-full", dot)} />
                {title}
                <span className="ml-auto text-sm font-normal">{parcels.length}</span>
              </h2>
              {parcels.length ? (
                <ul className="flex max-h-[70vh] flex-col gap-2 overflow-y-auto p-1" tabIndex={0} aria-label={`${title} parcels`}>
                  {parcels.map((parcel) => (
                    <Tag key={parcel.id} parcel={parcel} />
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">{empty}</p>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
