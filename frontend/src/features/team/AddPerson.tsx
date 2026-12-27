import { useState, type FormEvent } from "react";
import { ApiError } from "@/api/client";
import { addPerson } from "@/api/endpoints";
import type { NewPerson, Role } from "@/api/types";
import { Panel } from "@/components/shared/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ROLE_HINTS, ROLES } from "@/domain/labels";
import { cn } from "@/lib/utils";

const EMPTY: NewPerson = { name: "", email: "", password: "", role: "operator" };

const FIELDS = [
  ["name", "Name", "text", 1, "Priya Sharma"],
  ["email", "Email", "email", 3, "priya@company.com"],
  ["password", "Password", "password", 12, "At least 12 characters"],
] as const;

export function AddPerson({ onAdded }: { onAdded: () => void }) {
  const [draft, setDraft] = useState(EMPTY);
  const [result, setResult] = useState<{ failed: boolean; text: string }>();
  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await addPerson(draft);
      setDraft(EMPTY);
      setResult({ failed: false, text: `${draft.name} can now sign in.` });
      onAdded();
    } catch (error) {
      const taken = error instanceof ApiError && error.status === 409;
      setResult({
        failed: true,
        text: taken ? "That email already has an account." : "That person could not be added.",
      });
    }
  }
  return (
    <Panel title="Add someone" hint="They sign in with this email and password">
      <form onSubmit={submit} className="flex flex-col gap-3">
        {FIELDS.map(([key, label, type, min, example]) => (
          <label key={key} className="flex flex-col gap-1 text-sm font-semibold">
            {label}
            <Input
              type={type}
              required
              minLength={min}
              placeholder={example}
              className="font-normal"
              autoComplete={key === "password" ? "new-password" : "off"}
              value={draft[key]}
              onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
            />
          </label>
        ))}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">Role</legend>
          {(Object.keys(ROLES) as Role[]).map((role) => (
            <label
              key={role}
              className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-checked:border-primary has-checked:bg-accent"
            >
              <input
                type="radio"
                name="role"
                className="mt-0.5 size-4 accent-primary"
                checked={draft.role === role}
                onChange={() => setDraft({ ...draft, role })}
              />
              <span className="text-sm">
                <strong className="block">{ROLES[role]}</strong>
                <span className="text-muted-foreground">{ROLE_HINTS[role]}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {result && (
          <p
            role={result.failed ? "alert" : "status"}
            className={cn("text-sm", result.failed ? "text-destructive" : "text-good")}
          >
            {result.text}
          </p>
        )}
        <Button type="submit">Add person</Button>
      </form>
    </Panel>
  );
}
