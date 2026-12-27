import { Search } from "lucide-react";
import { useState } from "react";
import type { Lane, Summary } from "@/api/types";
import { Avatar } from "@/components/shared/Avatar";
import { Deadline } from "@/components/shared/Deadline";
import { Pill } from "@/components/shared/Pill";
import { Input } from "@/components/ui/input";
import { ago } from "@/domain/format";
import { isOpen, LANE_ORDER, LANES, LANGUAGES, REASONS } from "@/domain/labels";
import { textLang } from "@/domain/thread";
import { cn } from "@/lib/utils";
import { matches, NO_FILTER, type Filter } from "./filter";

function Row({ parcel, active }: { parcel: Summary; active: boolean }) {
  return (
    <li>
      <a
        href={`#/inbox/${parcel.id}`}
        aria-current={active ? "true" : undefined}
        className={cn("flex gap-3 border-l-4 border-transparent px-3 py-3 hover:bg-muted", active && "border-primary bg-accent")}
      >
        <Avatar name={parcel.brand} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <strong className="truncate">
              {parcel.brand} · {parcel.awb_tail}
            </strong>
            <span className="shrink-0 text-xs text-muted-foreground">{ago(parcel.last_at)}</span>
          </span>
          <span lang={textLang(parcel.preview, parcel.language)} className="block truncate text-sm text-muted-foreground">
            {parcel.preview}
          </span>
          <span className="mt-1.5 flex flex-wrap gap-1">
            <Pill>{REASONS[parcel.reason_code] ?? parcel.reason_code}</Pill>
            {isOpen(parcel.lane) && <Deadline since={parcel.opened_at} />}
            {parcel.assignee && <Pill tone="info">{parcel.assignee.split("@")[0]}</Pill>}
          </span>
        </span>
      </a>
    </li>
  );
}

const PICKS = [
  ["language", "Language", LANGUAGES],
  ["reason", "Reason", REASONS],
] as const;

export function CaseList({ cases, selected }: { cases: Summary[] | undefined; selected: string }) {
  const [filter, setFilter] = useState<Filter>(NO_FILTER);
  const [chosen, setLane] = useState<Lane>();
  const found = cases?.filter((parcel) => matches(parcel, filter)) ?? [];
  const current = cases?.find((parcel) => parcel.id === selected)?.lane;
  const lane = chosen ?? current ?? (cases?.some((p) => p.lane === "needs_you") ? "needs_you" : "talking");
  const rows = found.filter((parcel) => parcel.lane === lane);
  return (
    <section aria-label="Parcels" className="flex min-h-0 flex-col border-r bg-card">
      <div className="flex flex-col gap-3 border-b p-3">
        <h1 className="text-xl font-extrabold">Inbox</h1>
        <div className="relative" role="search">
          <Search aria-hidden="true" className="absolute top-3.5 left-3 size-4 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Find a parcel"
            placeholder="Parcel number or seller"
            className="pl-9"
            value={filter.find}
            onChange={(event) => setFilter({ ...filter, find: event.target.value })}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          {PICKS.map(([name, label, options]) => (
            <select
              key={name}
              aria-label={label}
              className="text-sm"
              value={filter[name]}
              onChange={(event) => setFilter({ ...filter, [name]: event.target.value })}
            >
              <option value="">Any {label.toLowerCase()}</option>
              {Object.entries(options).map(([code, text]) => (
                <option key={code} value={code}>
                  {text}
                </option>
              ))}
            </select>
          ))}
        </div>
        <div role="group" aria-label="Queues" className="grid grid-cols-4 gap-1 rounded-xl bg-muted p-1">
          {LANE_ORDER.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === lane}
              className={cn("min-h-11 rounded-lg text-xs font-semibold text-muted-foreground", key === lane && "bg-card text-foreground shadow-xs")}
              onClick={() => setLane(key)}
            >
              <span className="block">{LANES[key].title}</span>{" "}
              <span>{found.filter((p) => p.lane === key).length}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto" tabIndex={0}>
        {rows.length ? (
          <ul className="divide-y">
            {rows.map((parcel) => (
              <Row key={parcel.id} parcel={parcel} active={parcel.id === selected} />
            ))}
          </ul>
        ) : (
          <p className="p-4 text-sm text-muted-foreground">{cases ? LANES[lane].empty : "Loading parcels"}</p>
        )}
      </div>
    </section>
  );
}
