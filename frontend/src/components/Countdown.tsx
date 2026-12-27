import { cn } from "@/lib/utils";
import { span } from "@/words";

const LIMIT = 120;

export function Countdown({ since }: { since: string }) {
  const spent = Math.max(0, (Date.now() - Date.parse(since)) / 60000);
  const left = Math.round(LIMIT - spent);
  const late = left < 0;
  return (
    <span className="col-span-2 flex flex-col gap-1">
      <span className={cn("text-xs font-semibold", late ? "text-signal" : "text-muted-foreground")}>
        {late ? `Over by ${span(-left)}` : `${span(left)} left`}
      </span>
      <span aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-muted">
        <span
          className={cn("block h-full rounded-full", late ? "bg-signal" : "bg-foreground/50")}
          style={{ width: `${Math.min(100, (spent / LIMIT) * 100)}%` }}
        />
      </span>
    </span>
  );
}
