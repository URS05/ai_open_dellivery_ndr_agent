import { IndianRupee, MessageCircle, PackageCheck, Timer, Truck, Zap } from "lucide-react";
import type { Numbers as Data } from "@/api";
import { Card } from "@/components/ui/card";
import { useLive } from "@/useLive";
import { Counter } from "./animata/counter";

const rupees = (value: number) => `₹${value.toFixed(2)}`;

export function Numbers() {
  const { data } = useLive<Data>("/api/ops/metrics", 10000);
  if (!data) return null;
  const of = `of ${data.total}`;
  const items = [
    { name: "Rescued", value: data.rescued, note: "Delivered after we stepped in", Icon: Truck },
    { name: "Rescue booked", value: data.booked, unit: of, note: "Waiting for delivery", Icon: PackageCheck },
    { name: "Replied", value: data.replied, unit: of, note: "Customers who answered", Icon: MessageCircle },
    { name: "Reached in 30 min", value: data.contacted_in_30_min, unit: of, note: "From the failed attempt", Icon: Zap },
    { name: "Median to resolve", value: data.median_resolve_minutes, unit: "min", note: "From opening", Icon: Timer },
    { name: "Cost per booking", value: data.cost_per_booking_inr, format: rupees, note: "At the configured price", Icon: IndianRupee },
  ];
  return (
    <section aria-label="Numbers so far">
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(10.5rem,1fr))] gap-3">
        {items.map(({ name, value, unit, note, format, Icon }) => (
          <Card key={name} className="rise gap-1 p-4">
            <dt className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
              {name}
              <Icon aria-hidden="true" className="size-4 text-signal" />
            </dt>
            <dd className="text-2xl font-bold">
              {value === null ? (
                "None yet"
              ) : (
                <>
                  <Counter value={value} format={format} />
                  {unit && <span className="ml-1 text-sm font-normal text-muted-foreground">{unit}</span>}
                </>
              )}
            </dd>
            <dd className="text-xs text-muted-foreground">{note}</dd>
          </Card>
        ))}
      </dl>
    </section>
  );
}
