import { useState, type FormEvent } from "react";
import type { Change } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel } from "./Panel";

const KINDS: [Change["kind"], string][] = [
  ["reattempt", "Deliver again"],
  ["address", "Change the address"],
  ["payment-mode", "Switch to online payment"],
  ["rto", "Return to seller"],
];
const ADDRESS = [
  ["line1", "House and area"],
  ["landmark", "Landmark"],
  ["pincode", "Pincode"],
] as const;

export function ActionPanel({ onRun }: { onRun: (body: Record<string, string>) => void }) {
  const [kind, setKind] = useState<Change["kind"]>("reattempt");
  const [fields, setFields] = useState<Record<string, string>>({ slot: "morning" });
  const set = (name: string, value: string) => setFields({ ...fields, [name]: value });
  function submit(event: FormEvent) {
    event.preventDefault();
    const names = kind === "reattempt" ? ["date", "slot"] : kind === "address" ? ADDRESS.map(([n]) => n) : [];
    onRun({ kind, ...Object.fromEntries(names.map((name) => [name, fields[name]])) });
  }
  const field = (name: string, label: string, type = "text") => (
    <label key={name} className="flex flex-col gap-1 text-sm">
      {label}
      <Input type={type} required value={fields[name] ?? ""} onChange={(e) => set(name, e.target.value)} />
    </label>
  );
  return (
    <Panel title="Desk action" hint="The same rules apply as for a customer yes">
      <form onSubmit={submit} className="flex flex-col gap-2">
        <label className="flex flex-col gap-1 text-sm">
          Action
          <select value={kind} onChange={(e) => setKind(e.target.value as Change["kind"])}>
            {KINDS.map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
        {kind === "reattempt" && (
          <>
            {field("date", "Delivery day", "date")}
            <label className="flex flex-col gap-1 text-sm">
              Time
              <select value={fields.slot} onChange={(e) => set("slot", e.target.value)}>
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="evening">Evening</option>
              </select>
            </label>
          </>
        )}
        {kind === "address" && ADDRESS.map(([name, label]) => field(name, label))}
        <Button type="submit">Run action</Button>
      </form>
    </Panel>
  );
}
