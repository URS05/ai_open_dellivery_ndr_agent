import { IndianRupee, MessageCircle, PackageCheck, Timer, Truck, Zap } from "lucide-react";
import { paths } from "@/api/endpoints";
import type { Metrics } from "@/api/types";
import { Counter } from "@/components/shared/Counter";
import { rupees } from "@/domain/format";
import { useLive } from "@/hooks/useLive";

function items(data: Metrics) {
  const of = `of ${data.total}`;
  return [
    { name: "Rescued", value: data.rescued, note: "Delivered after we stepped in", Icon: Truck },
    { name: "Booked", value: data.booked, unit: of, note: "Waiting for delivery", Icon: PackageCheck },
    { name: "Replied", value: data.replied, unit: of, note: "Customers who answered", Icon: MessageCircle },
    { name: "In 30 min", value: data.contacted_in_30_min, unit: of, note: "Reached after the failed attempt", Icon: Zap },
    { name: "To resolve", value: data.median_resolve_minutes, unit: "min", note: "Median from opening", Icon: Timer },
    { name: "Per booking", value: data.cost_per_booking_inr, format: rupees, note: "At the configured price", Icon: IndianRupee },
  ];
}

export function Numbers() {
  const { data } = useLive<Metrics>(paths.metrics, 10000);
  return (
    <section aria-label="Numbers so far">
      <dl className="grid min-h-28 grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-3">
        {data &&
          items(data).map(({ name, value, unit, note, format, Icon }) => (
            <div key={name} className="rise rounded-2xl border bg-card p-4">
              <dt className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground">
                {name}
                <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg bg-accent text-good">
                  <Icon className="size-4" />
                </span>
              </dt>
              <dd className="text-3xl font-extrabold tracking-tight">
                {value === null ? (
                  <span className="text-lg">None yet</span>
                ) : (
                  <>
                    <Counter value={value} format={format} />
                    {unit && <span className="ml-1 text-sm font-medium text-muted-foreground">{unit}</span>}
                  </>
                )}
              </dd>
              <dd className="mt-1 text-xs text-muted-foreground">{note}</dd>
            </div>
          ))}
      </dl>
    </section>
  );
}
