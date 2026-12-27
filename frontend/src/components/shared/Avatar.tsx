import { initials } from "@/domain/format";
import { cn } from "@/lib/utils";

const TINTS = [
  "bg-[#e3eefc] text-[#1b4f9c]",
  "bg-[#fdeadf] text-[#93390b]",
  "bg-[#e0f3ea] text-[#0d5c43]",
  "bg-[#f1e8fd] text-[#5b2ea6]",
  "bg-[#fcefd2] text-[#7a4d00]",
];

export function Avatar({ name, className }: { name: string; className?: string }) {
  const tint = TINTS[[...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % TINTS.length];
  return (
    <span
      aria-hidden="true"
      className={cn("grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold", tint, className)}
    >
      {initials(name)}
    </span>
  );
}
