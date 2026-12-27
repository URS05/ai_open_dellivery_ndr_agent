import { useState, type FormEvent } from "react";
import type { ActionKind } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ACTIONS } from "@/domain/labels";

const SLOTS = { morning: "Morning", afternoon: "Afternoon", evening: "Evening" };

const FIELDS: Record<ActionKind, [string, string, string?][]> = {
  reattempt: [["date", "Delivery day", "date"]],
  address: [
    ["line1", "House and area"],
    ["landmark", "Landmark"],
    ["pincode", "Pincode"],
  ],
  "payment-mode": [],
  rto: [],
};

export function DeskAction({ onRun }: { onRun: (body: Record<string, string>) => void }) {
  const [kind, setKind] = useState<ActionKind>("reattempt");
  const [fields, setFields] = useState<Record<string, string>>({ slot: "morning" });
  const set = (name: string, value: string) => setFields({ ...fields, [name]: value });
  function submit(event: FormEvent) {
    event.preventDefault();
    const names = FIELDS[kind].map(([name]) => name);
    if (kind === "reattempt") names.push("slot");
    onRun({ kind, ...Object.fromEntries(names.map((name) => [name, fields[name]])) });
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <h3 className="font-bold">Desk action</h3>
      <p className="text-xs text-muted-foreground">The same rules apply as for a customer yes.</p>
      <label className="flex flex-col gap-1 text-sm">
        Action
        <select value={kind} onChange={(e) => setKind(e.target.value as ActionKind)}>
          {Object.entries(ACTIONS).map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
      </label>
      {FIELDS[kind].map(([name, label, type = "text"]) => (
        <label key={name} className="flex flex-col gap-1 text-sm">
          {label}
          <Input type={type} required value={fields[name] ?? ""} onChange={(e) => set(name, e.target.value)} />
        </label>
      ))}
      {kind === "reattempt" && (
        <label className="flex flex-col gap-1 text-sm">
          Time
          <select value={fields.slot} onChange={(e) => set("slot", e.target.value)}>
            {Object.entries(SLOTS).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
      )}
      <Button type="submit">Run action</Button>
    </form>
  );
}
