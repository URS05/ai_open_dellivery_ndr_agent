import { Activity, ChartColumn, Inbox, LayoutDashboard, LogOut, PackageCheck, Users } from "lucide-react";
import type { ReactNode } from "react";
import { token } from "@/api/client";
import { paths } from "@/api/endpoints";
import type { Metrics, Person } from "@/api/types";
import { Avatar } from "@/components/shared/Avatar";
import { Button } from "@/components/ui/button";
import { ROLES } from "@/domain/labels";
import { SignIn } from "@/features/auth/SignIn";
import { useLive } from "@/hooks/useLive";
import { cn } from "@/lib/utils";

const PAGES = [
  ["", "Control tower", LayoutDashboard],
  ["inbox", "Inbox", Inbox],
  ["insights", "Insights", ChartColumn],
  ["team", "Team", Users],
  ["system", "System", Activity],
] as const;

function Waiting() {
  const { data } = useLive<Metrics>(paths.metrics, 10000);
  if (!data?.needs_desk) return null;
  return (
    <span className="ml-auto rounded-full bg-[#ffb48f] px-2 text-xs font-bold text-[#3a1400]">
      <span aria-hidden="true">{data.needs_desk}</span>
      <span className="sr-only">{data.needs_desk} waiting</span>
    </span>
  );
}

type Props = { page: string; children: (me: Person) => ReactNode };

export function Shell({ page, children }: Props) {
  const { data: me, error, refresh } = useLive<Person>(paths.me, 10000);
  if (error?.status === 401) return <SignIn onDone={refresh} />;
  if (!me) {
    return <main className="p-8">{error ? "Cannot reach the server. Retrying." : "Loading"}</main>;
  }
  function signOut() {
    token.save("");
    void refresh();
  }
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <header className="flex flex-wrap items-center gap-3 bg-sidebar p-3 text-white md:sticky md:top-0 md:h-dvh md:flex-col md:items-stretch md:p-4">
        <p className="flex items-center gap-2 text-lg font-extrabold">
          <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg bg-[#7ee0b5] text-sidebar">
            <PackageCheck className="size-5" />
          </span>
          Delivery Saathi
        </p>
        <nav aria-label="Desk" className="flex flex-wrap gap-1 md:mt-6 md:flex-col">
          {PAGES.map(([path, name, Icon]) => (
            <a
              key={name}
              href={`#/${path}`}
              aria-current={page === path ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-white/80 hover:bg-white/10",
                page === path && "bg-white/15 text-white",
              )}
            >
              <Icon aria-hidden="true" className="size-4" />
              <span className="sr-only md:not-sr-only">{name}</span>
              {path === "inbox" && <Waiting />}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3 md:mt-auto md:ml-0 md:border-t md:border-white/15 md:pt-4">
          <Avatar name={me.name} className="hidden md:grid" />
          <p className="hidden min-w-0 text-sm font-semibold md:block">
            {me.name}
            <span className="block text-xs font-normal text-white/70">{ROLES[me.role]}</span>
          </p>
          <Button variant="ghost" size="icon" aria-label="Sign out" className="ml-auto hover:bg-white/10 hover:text-white" onClick={signOut}>
            <LogOut aria-hidden="true" />
          </Button>
        </div>
      </header>
      <main className="min-w-0">{children(me)}</main>
    </div>
  );
}
