import { motion } from "motion/react";
import type { Summary } from "@/api/types";
import { DOTS } from "@/components/shared/Pill";
import { Panel } from "@/components/shared/Panel";
import { percent } from "@/domain/format";
import { LANE_ORDER, LANES } from "@/domain/labels";
import { cn } from "@/lib/utils";

export function Pipeline({ cases }: { cases: Summary[] }) {
  const counts = LANE_ORDER.map((lane) => ({
    lane,
    ...LANES[lane],
    count: cases.filter((parcel) => parcel.lane === lane).length,
  }));
  return (
    <Panel title="Rescue pipeline" hint={`${cases.length} parcels on the desk`}>
      <div aria-hidden="true" className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted">
        {counts.map(({ lane, tone, count }) => (
          <motion.span
            key={lane}
            className={cn("h-full", DOTS[tone])}
            initial={{ width: 0 }}
            animate={{ width: percent(count, cases.length) }}
            transition={{ duration: 0.7, ease: "easeOut" }}
          />
        ))}
      </div>
      <ul className="flex flex-col divide-y">
        {counts.map(({ lane, title, tone, count }) => (
          <li key={lane} className="flex items-center gap-2 py-3 text-sm">
            <span aria-hidden="true" className={cn("size-2.5 rounded-full", DOTS[tone])} />
            <span className="font-medium">{title}</span>
            <span className="ml-auto text-muted-foreground">{percent(count, cases.length)}</span>
            <strong className="w-10 text-right text-base">{count}</strong>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
