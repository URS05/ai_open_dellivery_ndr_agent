import type { Change, Detail } from "../api";
import { LANGUAGES, REASONS } from "../words";

const TITLES: Record<Change["kind"], string> = {
  reattempt: "Deliver again",
  address: "Change the address",
  "payment-mode": "Switch to online payment",
  rto: "Return to seller",
};

const STAMPS: Record<Change["state"], string> = {
  awaiting_yes: "Waiting for yes",
  written: "Written to TMS",
  unknown: "Outcome unknown",
  rejected: "TMS said no",
};

export function ShippingLabel({ parcel }: { parcel: Detail }) {
  const { change } = parcel;
  return (
    <aside className="label" aria-label="Shipping label">
      <div className="barcode" aria-hidden="true" />
      <p className="awb">
        <span>Parcel ending</span> {parcel.awb_tail}
      </p>
      <dl>
        <dt>Seller</dt>
        <dd>{parcel.brand}</dd>
        <dt>Collect</dt>
        <dd>₹{parcel.cod_amount}</dd>
        <dt>What happened</dt>
        <dd>{REASONS[parcel.reason_code] ?? parcel.reason_code}</dd>
        <dt>Speaks</dt>
        <dd>{LANGUAGES[parcel.language] ?? parcel.language}</dd>
      </dl>
      <section>
        <h2>{change ? TITLES[change.kind] : "Nothing to write yet"}</h2>
        {change && (
          <>
            <dl>
              {Object.entries(change.details).map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <p className={`stamp ${change.state}`}>{STAMPS[change.state]}</p>
          </>
        )}
      </section>
    </aside>
  );
}
