import type { Detail } from "@/api";
import { eventName } from "@/words";
import { Panel } from "./Panel";

export function History({ events }: { events: NonNullable<Detail["timeline"]> }) {
  return (
    <Panel title="History">
      <ol className="ml-1 flex flex-col gap-3 border-l pl-4 text-sm">
        {events.map((event, index) => (
          <li key={index} className="relative">
            <span aria-hidden="true" className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-signal" />
            <span className="block">
              {eventName(event.kind)}
              {event.actor && ` by ${event.actor}`}
            </span>
            <time className="text-xs text-muted-foreground" dateTime={event.at}>
              {new Date(event.at).toLocaleString()}
            </time>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
