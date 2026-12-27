import { ChevronRight } from "lucide-react";
import type { Summary } from "@/api/types";
import { Avatar } from "@/components/shared/Avatar";
import { Deadline } from "@/components/shared/Deadline";
import { Panel } from "@/components/shared/Panel";
import { Pill } from "@/components/shared/Pill";
import { isOpen, LANES, REASONS } from "@/domain/labels";

const SHOWN = 6;

export function Attention({ cases }: { cases: Summary[] }) {
  const urgency = (parcel: Summary) => (parcel.lane === "needs_you" ? 0 : 1);
  const open = cases
    .filter((parcel) => isOpen(parcel.lane))
    .sort((a, b) => urgency(a) - urgency(b) || Date.parse(a.opened_at) - Date.parse(b.opened_at));
  return (
    <Panel title="Needs attention" hint="The desk first, then the oldest open chats" className="xl:col-span-2">
      {open.length === 0 && <p className="text-sm text-muted-foreground">Nothing is open.</p>}
      <ul className="flex flex-col divide-y">
        {open.slice(0, SHOWN).map((parcel) => (
          <li key={parcel.id}>
            <a href={`#/inbox/${parcel.id}`} className="flex flex-wrap items-center gap-3 rounded-xl px-2 py-3 hover:bg-muted">
              <Avatar name={parcel.brand} />
              <span className="min-w-0 flex-1 basis-44">
                <strong className="block">Parcel {parcel.awb_tail}</strong>
                <span className="block text-sm text-muted-foreground">
                  {parcel.brand} · {REASONS[parcel.reason_code] ?? parcel.reason_code}
                </span>
              </span>
              <strong>₹{parcel.cod_amount}</strong>
              <Deadline since={parcel.opened_at} />
              <Pill tone={LANES[parcel.lane].tone}>{LANES[parcel.lane].title}</Pill>
              <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
            </a>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
