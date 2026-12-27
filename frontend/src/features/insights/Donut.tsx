import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Legend, SERIES } from "@/components/shared/Legend";

export function Donut({ rows }: { rows: { name: string; total: number }[] }) {
  return (
    <>
      <div className="h-48" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 300, height: 192 }}>
          <PieChart accessibilityLayer={false}>
            <Pie data={rows} dataKey="total" nameKey="name" innerRadius="62%" outerRadius="90%" stroke="var(--card)" strokeWidth={2} rootTabIndex={-1}>
              {rows.map((row, index) => (
                <Cell key={row.name} fill={SERIES[index]} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <Legend items={rows.map((row) => `${row.name}: ${row.total}`)} />
    </>
  );
}
