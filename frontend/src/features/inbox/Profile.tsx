import type { Change, Detail, Person } from "@/api/types";
import { Deadline } from "@/components/shared/Deadline";
import { Pill } from "@/components/shared/Pill";
import { ACTIONS, canSupervise, CHANGE_STATES, isOpen, LANES, LANGUAGES, REASONS } from "@/domain/labels";
import type { Act } from "./Conversation";
import { DeskAction } from "./DeskAction";
import { Owner } from "./Owner";

function Pairs({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="flex flex-col divide-y text-sm">
      {rows.map(([name, value]) => (
        <div key={name} className="flex justify-between gap-4 py-2">
          <dt className="text-muted-foreground first-letter:uppercase">{name}</dt>
          <dd className="text-right font-semibold break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ProposedChange({ change }: { change: Change | null }) {
  return (
    <div className="rounded-2xl border border-primary/30 bg-accent p-4">
      <h3 className="font-bold">{change ? ACTIONS[change.kind] : "Nothing to write yet"}</h3>
      {change && (
        <>
          <Pairs rows={Object.entries(change.details)} />
          <Pill tone={CHANGE_STATES[change.state].tone} className="mt-2 bg-card">
            {CHANGE_STATES[change.state].label}
          </Pill>
        </>
      )}
    </div>
  );
}

export function Profile({ parcel, me, act }: { parcel: Detail; me: Person; act: Act }) {
  const lane = LANES[parcel.lane];
  return (
    <aside aria-label="Parcel details" className="flex min-w-0 flex-col gap-4 border-l bg-card p-4 xl:min-h-0 xl:overflow-y-auto" tabIndex={0}>
      <div className="rounded-2xl bg-sidebar p-4 text-white">
        <p className="text-xs text-white/70">Cash to collect</p>
        <p className="text-3xl font-extrabold">₹{parcel.cod_amount}</p>
        <div aria-hidden="true" className="mt-3 h-6 bg-[repeating-linear-gradient(90deg,#fff_0_2px,transparent_2px_5px,#fff_5px_9px,transparent_9px_11px)] opacity-60" />
        <div className="mt-3 flex flex-wrap gap-2">
          <Pill tone={lane.tone}>{lane.title}</Pill>
          {isOpen(parcel.lane) && <Deadline since={parcel.opened_at} />}
        </div>
      </div>
      <Pairs
        rows={[
          ["Seller", parcel.brand],
          ["What happened", REASONS[parcel.reason_code] ?? parcel.reason_code],
          ["Speaks", LANGUAGES[parcel.language] ?? parcel.language],
        ]}
      />
      <ProposedChange change={parcel.change} />
      <Owner parcel={parcel} me={me} onAssign={(email) => act("assign", { email })} />
      {parcel.status === "human_takeover" && canSupervise(me.role) && (
        <DeskAction onRun={(body) => act("action", body)} />
      )}
    </aside>
  );
}
