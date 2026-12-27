import { useId, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Props = {
  title: string;
  hint?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
};

export function Panel({ title, hint, action, className, children }: Props) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("rise min-w-0", className)}>
      <Card className="h-full gap-4 rounded-2xl p-5 shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 id={id} className="font-bold">
              {title}
            </h2>
            {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
          </div>
          {action}
        </div>
        {children}
      </Card>
    </section>
  );
}

type PageProps = { title: string; hint?: string; children: ReactNode; actions?: ReactNode };

export function Page({ title, hint, actions, children }: PageProps) {
  return (
    <div className="mx-auto flex w-full max-w-[90rem] flex-col gap-5 p-4 md:p-7">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
          {hint && <p className="text-muted-foreground">{hint}</p>}
        </div>
        {actions}
      </header>
      {children}
    </div>
  );
}
