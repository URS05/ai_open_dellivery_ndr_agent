import type { Detail } from "../api";
import { eventName } from "../words";

export function History({ events }: { events: NonNullable<Detail["timeline"]> }) {
  return (
    <section className="history" aria-labelledby="history">
      <h2 id="history">History</h2>
      <ol>
        {events.map((event, index) => (
          <li key={index}>
            <span>
              {eventName(event.kind)}
              {event.actor && ` by ${event.actor}`}
            </span>
            <time dateTime={event.at}>{new Date(event.at).toLocaleString()}</time>
          </li>
        ))}
      </ol>
    </section>
  );
}
