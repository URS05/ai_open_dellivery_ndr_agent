import { useState, type FormEvent } from "react";
import { request, type Person } from "@/api";
import { PageTitle, Panel } from "@/components/Panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLive } from "@/useLive";

const EMPTY = { name: "", email: "", password: "", role: "operator" };
const FIELDS = [
  ["name", "Name", "text", 1],
  ["email", "Email", "email", 3],
  ["password", "Password", "password", 12],
] as const;

export function Team({ me }: { me: Person }) {
  const { data, error, run } = useLive<Person[]>("/api/ops/users", 15000);
  const [draft, setDraft] = useState(EMPTY);
  const [failed, setFailed] = useState(false);
  const admin = me.role === "admin";
  const list = () => request<Person[]>("/api/ops/users");

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await request("/api/ops/users", draft);
      setDraft(EMPTY);
      setFailed(false);
      await run(list);
    } catch {
      setFailed(true);
    }
  }
  const disable = (email: string) =>
    run(async () => {
      await request(`/api/ops/users/${encodeURIComponent(email)}/disable`, undefined, "POST");
      return list();
    });

  return (
    <>
      <PageTitle title="Team" />
      {error?.status === 403 && <p>Only supervisors can see the team.</p>}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[2fr_1fr]">
        {data && (
          <Panel title="People">
            <ul className="divide-y">
              {data.map((person) => (
                <li key={person.email} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="min-w-0">
                    <strong>{person.name}</strong>
                    <span className="block text-sm break-all text-muted-foreground">{person.email}</span>
                  </span>
                  <Badge variant="secondary" className="ml-auto">
                    {person.role}
                  </Badge>
                  {person.active === false && <Badge variant="outline">Disabled</Badge>}
                  {admin && person.active !== false && person.email !== me.email && (
                    <Button variant="outline" size="sm" onClick={() => disable(person.email)}>
                      Disable {person.name}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {admin && (
          <Panel title="Add someone" hint="Passwords need 12 characters">
            <form onSubmit={submit} className="flex flex-col gap-2">
              {FIELDS.map(([key, label, type, min]) => (
                <label key={key} className="flex flex-col gap-1 text-sm">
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
              <label className="flex flex-col gap-1 text-sm">
                Role
                <select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })}>
                  <option value="operator">Operator</option>
                  <option value="supervisor">Supervisor</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
              {failed && (
                <p role="alert" className="text-destructive">
                  That person could not be added.
                </p>
              )}
              <Button type="submit">Add person</Button>
            </form>
          </Panel>
        )}
      </div>
    </>
  );
}
