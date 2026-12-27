import type { Change, Detail } from "@/api";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { LANGUAGES, REASONS } from "@/words";

const TITLES: Record<Change["kind"], string> = {
  reattempt: "Deliver again",
  address: "Change the address",
  "payment-mode": "Switch to online payment",
  rto: "Return to seller",
};

const STAMPS: Record<Change["state"], [string, string]> = {
  awaiting_yes: ["Waiting for yes", "text-wait"],
  written: ["Written to TMS", "text-good"],
  unknown: ["Outcome unknown", "text-signal"],
  rejected: ["TMS said no", "text-signal"],
};

function Pairs({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      {rows.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-muted-foreground first-letter:uppercase">{name}</dt>
          <dd className="break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ShippingLabel({ parcel }: { parcel: Detail }) {
  const { change } = parcel;
  return (
    <aside aria-label="Shipping label">
      <Card className="rise gap-3 p-5">
        <div aria-hidden="true" className="h-8 bg-[repeating-linear-gradient(90deg,var(--foreground)_0_2px,transparent_2px_5px,var(--foreground)_5px_9px,transparent_9px_11px)]" />
        <p className="font-mono text-3xl font-bold">
          <span className="block font-sans text-xs font-normal text-muted-foreground">Parcel ending</span>
          {parcel.awb_tail}
        </p>
        <Pairs
          rows={[
            ["Seller", parcel.brand],
            ["Collect", `₹${parcel.cod_amount}`],
            ["What happened", REASONS[parcel.reason_code] ?? parcel.reason_code],
            ["Speaks", LANGUAGES[parcel.language] ?? parcel.language],
          ]}
        />
        <section className="flex flex-col gap-2 border-t border-dashed pt-3">
          <h2 className="font-semibold">{change ? TITLES[change.kind] : "Nothing to write yet"}</h2>
          {change && (
            <>
              <Pairs rows={Object.entries(change.details)} />
              <Badge variant="outline" className={cn("w-fit border-current uppercase", STAMPS[change.state][1])}>
                {STAMPS[change.state][0]}
              </Badge>
            </>
          )}
        </section>
      </Card>
    </aside>
  );
}
