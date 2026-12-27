import { paths, disablePerson } from "@/api/endpoints";
import { get } from "@/api/client";
import type { Person } from "@/api/types";
import { Avatar } from "@/components/shared/Avatar";
import { Page, Panel } from "@/components/shared/Panel";
import { Pill } from "@/components/shared/Pill";
import { Button } from "@/components/ui/button";
import { ROLES } from "@/domain/labels";
import { useLive } from "@/hooks/useLive";
import { AddPerson } from "./AddPerson";

export function Team({ me }: { me: Person }) {
  const { data, error, run } = useLive<Person[]>(paths.users, 15000);
  const admin = me.role === "admin";
  const list = () => get<Person[]>(paths.users);
  const disable = (email: string) =>
    run(async () => {
      await disablePerson(email);
      return list();
    });
  return (
    <Page title="Team" hint="Who can work the desk.">
      {error?.status === 403 && <p>Only supervisors can see the team.</p>}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[2fr_1fr]">
        {data && (
          <Panel title="People" hint={data.length === 1 ? "1 account" : `${data.length} accounts`}>
            <ul className="divide-y">
              {data.map((person) => (
                <li key={person.email} className="flex flex-wrap items-center gap-3 py-3">
                  <Avatar name={person.name} />
                  <span className="min-w-0">
                    <strong>{person.name}</strong>
                    <span className="block text-sm break-all text-muted-foreground">{person.email}</span>
                  </span>
                  <Pill tone="good" className="ml-auto">
                    {ROLES[person.role]}
                  </Pill>
                  {person.active === false && <Pill>Disabled</Pill>}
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
        {admin && <AddPerson onAdded={() => run(list)} />}
      </div>
    </Page>
  );
}
