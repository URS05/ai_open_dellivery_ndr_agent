import { useState, type FormEvent } from "react";
import { addPerson } from "@/api/endpoints";
import type { NewPerson, Role } from "@/api/types";
import { Panel } from "@/components/shared/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ROLES } from "@/domain/labels";

const EMPTY: NewPerson = { name: "", email: "", password: "", role: "operator" };

const FIELDS = [
  ["name", "Name", "text", 1],
  ["email", "Email", "email", 3],
  ["password", "Password", "password", 12],
] as const;

export function AddPerson({ onAdded }: { onAdded: () => void }) {
  const [draft, setDraft] = useState(EMPTY);
  const [failed, setFailed] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await addPerson(draft);
      setDraft(EMPTY);
      setFailed(false);
      onAdded();
    } catch {
      setFailed(true);
    }
  }
  return (
    <Panel title="Add someone" hint="Passwords need 12 characters">
      <form onSubmit={submit} className="flex flex-col gap-3">
        {FIELDS.map(([key, label, type, min]) => (
          <label key={key} className="flex flex-col gap-1 text-sm font-semibold">
            {label}
            <Input
              type={type}
              required
              minLength={min}
              autoComplete={key === "password" ? "new-password" : "off"}
              value={draft[key]}
              onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
            />
          </label>
        ))}
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Role
          <select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as Role })}>
            {Object.entries(ROLES).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
        {failed && (
          <p role="alert" className="text-sm text-destructive">
            That person could not be added.
          </p>
        )}
        <Button type="submit">Add person</Button>
      </form>
    </Panel>
  );
}
