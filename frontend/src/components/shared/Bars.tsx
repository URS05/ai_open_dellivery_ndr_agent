import { motion } from "motion/react";

export type Bar = { name: string; value: number; label: string; share: number };

export function Bars({ rows }: { rows: Bar[] }) {
  return (
    <ul className="flex flex-col gap-4">
      {rows.map((row) => (
        <li key={row.name} className="flex flex-col gap-1.5 text-sm">
          <span className="flex justify-between gap-3">
            <span className="font-medium">{row.name}</span>
            <span className="flex gap-2">
              <span className="text-muted-foreground">{row.value}</span>
              <strong>{row.label}</strong>
            </span>
          </span>
          <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
            <motion.span
              className="block h-full rounded-full bg-[var(--series-1)]"
              initial={{ width: 0 }}
              animate={{ width: `${row.share * 100}%` }}
              transition={{ duration: 0.6, ease: "easeOut" }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}
