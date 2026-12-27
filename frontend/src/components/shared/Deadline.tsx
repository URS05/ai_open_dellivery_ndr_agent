import { Timer } from "lucide-react";
import { deadline } from "@/domain/format";
import { Pill } from "./Pill";

export function Deadline({ since }: { since: string }) {
  const { late, label } = deadline(since);
  return (
    <Pill tone={late ? "urgent" : "info"}>
      <Timer aria-hidden="true" className="size-3" />
      {label}
    </Pill>
  );
}
