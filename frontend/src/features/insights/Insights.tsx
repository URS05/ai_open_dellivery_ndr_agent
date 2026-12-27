import { useState } from "react";
import { paths } from "@/api/endpoints";
import type { Report } from "@/api/types";
import { Bars } from "@/components/shared/Bars";
import { Page, Panel } from "@/components/shared/Panel";
import { ReasonBars } from "@/components/shared/ReasonBars";
import { Trend } from "@/components/shared/Trend";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { percent } from "@/domain/format";
import { LANGUAGES } from "@/domain/labels";
import { useLive } from "@/hooks/useLive";
import { Donut } from "./Donut";

const RANGES = [7, 30, 90];
const STEPS = ["opened", "replied", "booked", "delivered"] as const;
const VARIANTS: Record<string, string> = { A: "A: plain", B: "B: with an example reply" };
const COLUMNS = ["day", "opened", "booked", "closed"] as const;

const title = (word: string) => word[0].toUpperCase() + word.slice(1);

function Body({ days }: { days: number }) {
  const { data } = useLive<Report>(paths.analytics(days), 15000);
  if (!data) return <p>Loading insights</p>;
  const { funnel, daily, reasons, languages, variants } = data;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Panel title="Funnel" hint="Share of parcels opened in this period">
        <Bars
          rows={STEPS.map((step) => ({
            name: title(step),
            value: funnel[step],
            label: percent(funnel[step], funnel.opened),
            share: funnel.opened ? funnel[step] / funnel.opened : 0,
          }))}
        />
      </Panel>
      <Panel title="Why deliveries fail" hint="Parcels and booking rate by reason">
        <ReasonBars reasons={reasons} />
      </Panel>
      <Panel title="Day by day" hint="Indian time" className="lg:col-span-2">
        <Trend days={daily} />
        <details>
          <summary className="min-h-11 cursor-pointer content-center text-sm">Show the numbers</summary>
          <div className="max-h-64 overflow-auto" tabIndex={0}>
            <Table>
              <TableHeader>
                <TableRow>
                  {COLUMNS.map((column) => (
                    <TableHead key={column}>{title(column)}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {daily.map((row) => (
                  <TableRow key={row.day}>
                    {COLUMNS.map((column) => (
                      <TableCell key={column}>{row[column]}</TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </details>
      </Panel>
      <Panel title="Languages">
        <Donut rows={languages.map((row) => ({ ...row, name: LANGUAGES[row.name] ?? row.name }))} />
      </Panel>
      <Panel title="Opening messages" hint="Booking rate by variant. Small samples mislead">
        {variants.length ? (
          <Bars
            rows={variants.map((row) => ({
              name: VARIANTS[row.name] ?? row.name,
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

export default function Insights() {
  const [days, setDays] = useState(30);
  return (
    <Page
      title="Insights"
      hint="How the rescue is going."
      actions={
        <div role="group" aria-label="Period" className="flex gap-1 rounded-xl border bg-card p-1">
          {RANGES.map((range) => (
            <Button key={range} variant={range === days ? "default" : "ghost"} aria-pressed={range === days} onClick={() => setDays(range)}>
              {range} days
            </Button>
          ))}
        </div>
      }
    >
      <Body key={days} days={days} />
    </Page>
  );
}
