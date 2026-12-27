import { useState } from "react";
import type { Summary } from "../api";
import { Filters, matches, NO_FILTER } from "../components/Filters";
import { Numbers } from "../components/Numbers";
import { SignIn } from "../components/SignIn";
import { useLive } from "../useLive";
import { LANGUAGES, REASONS, waiting } from "../words";

const LANES: [Summary["lane"], string, string][] = [
  ["needs_you", "Needs you", "Nobody is waiting on the desk."],
  ["talking", "Talking", "No open chats."],
  ["booked", "Rescue booked", "Booked rescues land here. They count once delivered."],
  ["closed", "Closed", "Returns, opt outs and polite closes."],
];

const LATE_AFTER_MS = 2 * 60 * 60 * 1000;

function Tag({ parcel }: { parcel: Summary }) {
  const open = parcel.lane === "needs_you" || parcel.lane === "talking";
  const late = open && Date.now() - Date.parse(parcel.opened_at) > LATE_AFTER_MS;
  return (
    <li>
      <a className="tag" href={`#/case/${parcel.id}`}>
        <strong className="awb">{parcel.awb_tail}</strong>
        <span className="money">₹{parcel.cod_amount}</span>
        <span className="reason">{REASONS[parcel.reason_code] ?? parcel.reason_code}</span>
        <span className="meta">
          {parcel.brand} · {LANGUAGES[parcel.language] ?? parcel.language}
        </span>
        {open && (
          <span className={late ? "age late" : "age"}>
            {late ? "Over 2 h: " : "Open "}
            {waiting(parcel.opened_at)}
          </span>
        )}
      </a>
    </li>
  );
}

export function Board() {
  const { data, error, refresh } = useLive<Summary[]>("/api/ops/cases");
  const [filter, setFilter] = useState(NO_FILTER);
  if (error?.status === 401) return <SignIn onDone={refresh} />;
  return (
    <main>
      <header className="top">
        <h1>Rescue board</h1>
        <p role="status">
          {error
            ? "Cannot reach the server. Retrying."
            : data
              ? `${data.filter((p) => p.lane === "needs_you").length} waiting on you, ${data.length} parcels shown`
              : "Loading parcels"}
        </p>
      </header>
      {data && <Numbers />}
      <Filters value={filter} onChange={setFilter} />
      <div className="lanes">
        {LANES.map(([lane, title, empty]) => {
          const parcels =
            data?.filter((parcel) => parcel.lane === lane && matches(parcel, filter)) ?? [];
          return (
            <section key={lane} className={`lane ${lane}`} aria-labelledby={lane}>
              <h2 id={lane}>
                {title} <span className="count">{parcels.length}</span>
              </h2>
              {parcels.length ? (
                <ul>
                  {parcels.map((parcel) => (
                    <Tag key={parcel.id} parcel={parcel} />
                  ))}
                </ul>
              ) : (
                <p className="empty">{empty}</p>
              )}
            </section>
          );
        })}
      </div>
    </main>
  );
}
