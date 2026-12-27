import type { Report } from "@/api/types";
import { percent } from "@/domain/format";
import { REASONS } from "@/domain/labels";
import { Bars } from "./Bars";

export function ReasonBars({ reasons }: { reasons: Report["reasons"] }) {
  const most = Math.max(...reasons.map((row) => row.total), 1);
  return (
    <Bars
      rows={reasons.map((row) => ({
        name: REASONS[row.name] ?? row.name,
        value: row.total,
        label: `${percent(row.booked, row.total)} booked`,
        share: row.total / most,
      }))}
    />
  );
}
