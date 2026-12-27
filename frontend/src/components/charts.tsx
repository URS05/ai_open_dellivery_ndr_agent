import { motion } from "motion/react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Report } from "@/api";

export const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)"];

export const percent = (part: number, whole: number) => `${whole ? Math.round((part / whole) * 100) : 0}%`;

export type Bar = { name: string; value: number; label: string; share: number };

export function Bars({ rows }: { rows: Bar[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => (
        <li key={row.name} className="flex flex-col gap-1 text-sm">
          <span className="flex justify-between gap-3">
            <span>{row.name}</span>
            <span className="flex gap-2">
              <span className="text-muted-foreground">{row.value}</span>
              <strong>{row.label}</strong>
            </span>
          </span>
          <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-sm bg-muted">
            <motion.span
              className="block h-full rounded-r-sm bg-[var(--series-1)]"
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

export function Legend({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {items.map((item, index) => (
        <li key={item} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: SERIES[index] }} />
          {item}
        </li>
      ))}
    </ul>
  );
}

export function Trend({ days }: { days: Report["daily"] }) {
  return (
    <div className="h-64" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height: 256 }}>
        <AreaChart data={days} margin={{ left: -20, right: 8, top: 8 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="day" tickFormatter={(day: string) => day.slice(5)} tickLine={false} fontSize={12} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
          <Tooltip />
          {(["opened", "booked", "closed"] as const).map((key, index) => (
            <Area key={key} dataKey={key} type="monotone" stroke={SERIES[index]} fill={SERIES[index]} fillOpacity={0.1} strokeWidth={2} />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Donut({ rows }: { rows: { name: string; total: number }[] }) {
  return (
    <div className="h-48" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 300, height: 192 }}>
        <PieChart accessibilityLayer={false}>
          <Pie data={rows} dataKey="total" nameKey="name" innerRadius="60%" outerRadius="90%" stroke="var(--card)" strokeWidth={2} rootTabIndex={-1}>
            {rows.map((row, index) => (
              <Cell key={row.name} fill={SERIES[index]} />
            ))}
          </Pie>
          <Tooltip />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
