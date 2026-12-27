import { useId, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Props = { title: string; hint?: string; className?: string; children: ReactNode };

export function Panel({ title, hint, className, children }: Props) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("rise min-w-0", className)}>
      <Card className="h-full gap-3 p-5">
        <div>
          <h2 id={id} className="font-semibold">
            {title}
          </h2>
          {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
        </div>
        {children}
      </Card>
    </section>
  );
}

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {children}
    </header>
  );
}
