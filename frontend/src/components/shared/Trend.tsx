import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Report } from "@/api/types";
import { Legend, SERIES } from "./Legend";

const KEYS = ["opened", "booked", "closed"] as const;

export function Trend({ days }: { days: Report["daily"] }) {
  return (
    <>
      <Legend items={["Opened", "Booked", "Closed"]} />
      <div className="h-60" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height: 240 }}>
          <BarChart data={days} barGap={2} margin={{ left: -24, right: 8, top: 8 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="day" tickFormatter={(day: string) => day.slice(5)} tickLine={false} axisLine={false} fontSize={12} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
            <Tooltip cursor={{ fill: "var(--muted)" }} />
            {KEYS.map((key, index) => (
              <Bar key={key} dataKey={key} fill={SERIES[index]} maxBarSize={20} radius={[4, 4, 0, 0]} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}
