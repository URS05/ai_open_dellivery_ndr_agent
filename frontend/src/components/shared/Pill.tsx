import type { ReactNode } from "react";
import type { Tone } from "@/domain/labels";
import { cn } from "@/lib/utils";

export const DOTS: Record<Tone, string> = {
  urgent: "bg-signal",
  waiting: "bg-wait",
  good: "bg-good",
  info: "bg-info",
  neutral: "bg-muted-foreground",
};

const TONES: Record<Tone, string> = {
  urgent: "bg-[#fdeee6] text-signal",
  waiting: "bg-[#fbf0d6] text-wait",
  good: "bg-accent text-good",
  info: "bg-[#e8f0fc] text-info",
  neutral: "bg-muted text-muted-foreground",
};

type Props = { tone?: Tone; className?: string; children: ReactNode };

export function Pill({ tone = "neutral", className, children }: Props) {
  return (
    <span className={cn("inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", TONES[tone], className)}>
      {children}
    </span>
  );
}
