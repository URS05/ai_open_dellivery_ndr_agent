import { paths } from "@/api/endpoints";
import type { Detail, Person } from "@/api/types";
import { Button } from "@/components/ui/button";
import { canSupervise } from "@/domain/labels";
import { useLive } from "@/hooks/useLive";

type Props = { parcel: Detail; me: Person; onAssign: (email: string) => void };

function Picker({ parcel, onAssign }: Omit<Props, "me">) {
  const { data } = useLive<Person[]>(paths.users, 60000);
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

export function Owner({ parcel, me, onAssign }: Props) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-bold">Owner</h3>
      {canSupervise(me.role) ? (
        <Picker parcel={parcel} onAssign={onAssign} />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{parcel.assignee ?? "Nobody yet"}</p>
          {parcel.assignee !== me.email && (
            <Button variant="outline" onClick={() => onAssign(me.email)}>
              Assign to me
            </Button>
          )}
        </>
      )}
    </div>
  );
}
