import { useState } from "react";
import type { Report } from "@/api";
import { Bars, Donut, Legend, percent, Trend } from "@/components/charts";
import { PageTitle, Panel } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLive } from "@/useLive";
import { LANGUAGES, REASONS } from "@/words";

const RANGES = [7, 30, 90];
const STEPS = { opened: "Opened", replied: "Replied", booked: "Booked", delivered: "Delivered" };

function Body({ days }: { days: number }) {
  const { data } = useLive<Report>(`/api/ops/analytics?days=${days}`, 15000);
  if (!data) return <p>Loading insights</p>;
  const { funnel, daily, reasons, languages, variants } = data;
  const spoken = languages.map((row) => ({ ...row, name: LANGUAGES[row.name] ?? row.name }));
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Panel title="Funnel" hint="Share of parcels opened in this period">
        <Bars
          rows={Object.entries(STEPS).map(([key, name]) => ({
            name,
            value: funnel[key],
            label: percent(funnel[key], funnel.opened),
            share: funnel.opened ? funnel[key] / funnel.opened : 0,
          }))}
        />
      </Panel>
      <Panel title="Why deliveries fail" hint="Parcels and booking rate by reason">
        <Bars
          rows={reasons.map((row) => ({
            name: REASONS[row.name] ?? row.name,
            value: row.total,
            label: `${percent(row.booked, row.total)} booked`,
            share: row.total / Math.max(...reasons.map((r) => r.total)),
          }))}
        />
      </Panel>
      <Panel title="Day by day" hint="Indian time" className="lg:col-span-2">
        <Legend items={["Opened", "Booked", "Closed"]} />
        <Trend days={daily} />
        <details>
          <summary className="min-h-11 cursor-pointer content-center text-sm">Show the numbers</summary>
          <div className="max-h-64 overflow-auto" tabIndex={0}>
            <Table>
              <TableHeader>
                <TableRow>
                  {["Day", "Opened", "Booked", "Closed"].map((name) => (
                    <TableHead key={name}>{name}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {daily.map((row) => (
                  <TableRow key={row.day}>
                    <TableCell>{row.day}</TableCell>
                    <TableCell>{row.opened}</TableCell>
                    <TableCell>{row.booked}</TableCell>
                    <TableCell>{row.closed}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </details>
      </Panel>
      <Panel title="Languages">
        <Donut rows={spoken} />
        <Legend items={spoken.map((row) => `${row.name}: ${row.total}`)} />
      </Panel>
      <Panel title="Opening messages" hint="Booking rate by variant. Small samples mislead">
        {variants.length ? (
          <Bars
            rows={variants.map((row) => ({
              name: row.name === "A" ? "A: plain" : "B: with an example reply",
              value: row.total,
              label: percent(row.booked, row.total),
              share: row.total ? row.booked / row.total : 0,
            }))}
          />
        ) : (
          <p className="text-sm text-muted-foreground">No comparison is running.</p>
        )}
      </Panel>
    </div>
  );
}

export function Insights() {
  const [days, setDays] = useState(30);
  return (
    <>
      <PageTitle title="Insights">
        <div role="group" aria-label="Period" className="flex gap-1">
          {RANGES.map((range) => (
            <Button key={range} variant={range === days ? "default" : "outline"} aria-pressed={range === days} onClick={() => setDays(range)}>
              {range} days
            </Button>
          ))}
        </div>
      </PageTitle>
      <Body key={days} days={days} />
    </>
  );
}
