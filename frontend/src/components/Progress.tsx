import { Check } from "lucide-react";
import type { Detail } from "@/api";
import { cn } from "@/lib/utils";

export function Progress({ parcel }: { parcel: Detail }) {
  const seen = (test: (kind: string) => boolean) => !!parcel.timeline?.some((e) => test(e.kind));
  const steps: [string, boolean][] = [
    ["Contacted", parcel.messages.some((m) => m.direction === "outbound")],
    ["Replied", parcel.messages.some((m) => m.direction === "inbound")],
    ["Asked to confirm", !!parcel.change],
    ["Written to TMS", parcel.change?.state === "written"],
    ["Delivered", seen((kind) => kind === "delivered")],
  ];
  return (
    <ol aria-label="Progress" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {steps.map(([name, done]) => (
        <li key={name} className={cn("flex items-center gap-2 rounded-lg border p-2 text-xs", done ? "border-good bg-card font-semibold" : "text-muted-foreground")}>
          <span aria-hidden="true" className={cn("grid size-5 shrink-0 place-items-center rounded-full", done ? "bg-good text-white" : "bg-muted")}>
            {done && <Check className="size-3" />}
          </span>
          {name}
          <span className="sr-only">{done ? "done" : "not yet"}</span>
        </li>
      ))}
    </ol>
  );
}
