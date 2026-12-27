import { Check, Truck } from "lucide-react";
import type { Detail } from "@/api/types";
import { cn } from "@/lib/utils";

function steps(parcel: Detail): [string, boolean][] {
  const said = (direction: string) => parcel.messages.some((m) => m.direction === direction);
  return [
    ["Contacted", said("outbound")],
    ["Replied", said("inbound")],
    ["Confirm", !!parcel.change],
    ["Written", parcel.change?.state === "written"],
    ["Delivered", parcel.timeline.some((event) => event.kind === "delivered")],
  ];
}

export function Journey({ parcel }: { parcel: Detail }) {
  const route = steps(parcel);
  const reached = route.reduce((last, [, done], index) => (done ? index : last), 0);
  return (
    <ol aria-label="Progress" className="flex border-b bg-card px-4 py-3">
      {route.map(([name, done], index) => (
        <li key={name} className="relative flex flex-1 flex-col items-center gap-1 text-xs">
          {index > 0 && (
            <span aria-hidden="true" className={cn("absolute top-3 right-1/2 h-0.5 w-full", index <= reached ? "bg-primary" : "border-t-2 border-dashed")} />
          )}
          <span
            aria-hidden="true"
            className={cn("relative grid size-6 place-items-center rounded-full border-2 bg-card", done && "border-primary bg-primary text-white")}
          >
            {index === reached ? <Truck className="size-3" /> : done && <Check className="size-3" />}
          </span>
          <span className={done ? "font-semibold" : "text-muted-foreground"}>{name}</span>
          <span className="sr-only">{done ? "done" : "not yet"}</span>
        </li>
      ))}
    </ol>
  );
}
