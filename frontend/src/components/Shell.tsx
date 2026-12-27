import { Activity, ChartColumn, LayoutDashboard, LogOut, Users } from "lucide-react";
import type { ReactNode } from "react";
import { token, type Person } from "@/api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useLive } from "@/useLive";
import { SignIn } from "./SignIn";

const PAGES = [
  ["", "Board", LayoutDashboard],
  ["insights", "Insights", ChartColumn],
  ["team", "Team", Users],
  ["system", "System", Activity],
] as const;

type Props = { page: string; children: (me: Person) => ReactNode };

export function Shell({ page, children }: Props) {
  const { data: me, error, refresh } = useLive<Person>("/api/ops/me", 10000);
  if (error?.status === 401) return <SignIn onDone={refresh} />;
  if (!me) {
    const text = error ? "Cannot reach the server. Retrying." : "Loading";
    return <main className="p-8">{text}</main>;
  }
  function signOut() {
    token.save("");
    void refresh();
  }
  return (
    <div className="min-h-screen md:grid md:grid-cols-[14rem_minmax(0,1fr)]">
      <header className="flex flex-wrap items-center gap-3 bg-primary p-3 text-primary-foreground md:sticky md:top-0 md:h-screen md:flex-col md:items-stretch md:p-4">
        <p className="flex items-center gap-2 font-bold">
          <span aria-hidden="true" className="size-3 rounded-full bg-[var(--series-2)]" />
          Dellivery
        </p>
        <nav aria-label="Desk" className="flex flex-wrap gap-1 md:mt-4 md:flex-col">
          {PAGES.map(([path, name, Icon]) => (
            <a
              key={name}
              href={`#/${path}`}
              aria-current={page === path ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm hover:bg-white/10",
                page === path && "bg-white/15 font-semibold",
              )}
            >
              <Icon aria-hidden="true" className="size-4" />
              {name}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 text-sm md:mt-auto md:ml-0 md:flex-col md:items-start">
          <p>
            {me.name}
            <span className="block text-xs text-white/70">{me.role}</span>
          </p>
          <Button variant="ghost" size="sm" className="hover:bg-white/10 hover:text-white" onClick={signOut}>
            <LogOut aria-hidden="true" />
            Sign out
          </Button>
        </div>
      </header>
      <main className="flex min-w-0 flex-col gap-5 p-4 md:p-6">{children(me)}</main>
    </div>
  );
}
