import type { Detail, Person } from "@/api";
import { Button } from "@/components/ui/button";
import { useLive } from "@/useLive";
import { Panel } from "./Panel";

type Props = { parcel: Detail; me: Person; onAssign: (email: string) => void };

function Picker({ parcel, onAssign }: Omit<Props, "me">) {
  const { data } = useLive<Person[]>("/api/ops/users", 60000);
  return (
    <select aria-label="Assigned to" value={parcel.assignee ?? ""} onChange={(e) => onAssign(e.target.value)}>
      <option value="" disabled>
        Nobody yet
      </option>
      {data?.map((person) => (
        <option key={person.email} value={person.email}>
          {person.name}
        </option>
      ))}
    </select>
  );
}

export function Assignment({ parcel, me, onAssign }: Props) {
  return (
    <Panel title="Owner" hint={me.role === "operator" ? (parcel.assignee ?? "Nobody yet") : undefined}>
      {me.role !== "operator" ? (
        <Picker parcel={parcel} onAssign={onAssign} />
      ) : (
        parcel.assignee !== me.email && (
          <Button variant="outline" onClick={() => onAssign(me.email)}>
            Assign to me
          </Button>
        )
      )}
    </Panel>
  );
}
