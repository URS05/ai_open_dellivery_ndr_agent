import type { Numbers as Data } from "../api";
import { useLive } from "../useLive";

const rupees = (value: number | null) => (value === null ? "None yet" : `₹${value.toFixed(2)}`);

export function Numbers() {
  const { data } = useLive<Data>("/api/ops/metrics", 10000);
  if (!data) return null;
  const share = (part: number) => `${part} of ${data.total}`;
  const minutes = data.median_resolve_minutes;
  const items = [
    ["Rescued", String(data.rescued), "Delivered after we stepped in"],
    ["Rescue booked", share(data.booked), "Waiting for delivery"],
    ["Replied", share(data.replied), "Customers who answered"],
    ["Reached in 30 min", share(data.contacted_in_30_min), "From the failed attempt"],
    ["Median to resolve", minutes === null ? "None yet" : `${minutes} min`, "From opening"],
    ["Model cost per booking", rupees(data.model_cost_per_booking_inr), "At the configured price"],
  ];
  return (
    <section className="numbers" aria-label="Numbers so far">
      <dl>
        {items.map(([name, value, note]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
            <dd className="note">{note}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
