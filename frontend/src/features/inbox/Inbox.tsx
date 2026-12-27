import { MessagesSquare } from "lucide-react";
import { caseAction, paths } from "@/api/endpoints";
import type { Detail, Person, Summary } from "@/api/types";
import { useLive } from "@/hooks/useLive";
import { cn } from "@/lib/utils";
import { CaseList } from "./CaseList";
import { Conversation, type Act } from "./Conversation";
import { Profile } from "./Profile";

function Open({ id, me }: { id: string; me: Person }) {
  const { data, error, run } = useLive<Detail>(paths.case(id));
  if (!data) {
    return <p className="p-8">{error ? "Parcel not found." : "Loading parcel"}</p>;
  }
  const act: Act = (action, body) => run(() => caseAction(id, action, body));
  return (
    <div className="flex min-h-0 min-w-0 flex-col xl:grid xl:grid-cols-[minmax(0,1fr)_19rem] xl:overflow-hidden">
      <div className="flex h-[calc(100dvh-4rem)] min-h-[34rem] flex-col xl:h-full xl:min-h-0">
        {error && (
          <p role="alert" className="bg-[#fdeee6] px-4 py-2 text-sm text-signal">
            That did not work. Check the details and try again.
          </p>
        )}
        <Conversation parcel={data} act={act} />
      </div>
      <Profile parcel={data} me={me} act={act} />
    </div>
  );
}

export function Inbox({ id, me }: { id: string; me: Person }) {
  const { data } = useLive<Summary[]>(paths.cases);
  return (
    <div className="grid grid-cols-1 lg:h-dvh lg:grid-cols-[21rem_minmax(0,1fr)]">
      <div className={cn("min-h-0 lg:flex lg:flex-col", id ? "hidden" : "flex flex-col")}>
        <CaseList cases={data} selected={id} />
      </div>
      {id ? (
        <Open key={id} id={id} me={me} />
      ) : (
        <div className="hidden place-content-center justify-items-center gap-2 text-muted-foreground lg:grid">
          <MessagesSquare aria-hidden="true" className="size-10" />
          <p>Pick a parcel to see its conversation.</p>
        </div>
      )}
    </div>
  );
}
