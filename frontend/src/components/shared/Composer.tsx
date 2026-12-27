import { ArrowUp } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Props = { label: string; send?: string; onSend: (text: string) => Promise<boolean> };

export function Composer({ label, send = "Send", onSend }: Props) {
  const [text, setText] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    if (await onSend(text.trim())) setText("");
  }
  return (
    <form className="composer flex gap-2 rounded-2xl border bg-card p-2" onSubmit={submit}>
      <Input
        aria-label={label}
        placeholder={label}
        value={text}
        maxLength={2000}
        className="border-0 shadow-none"
        onChange={(event) => setText(event.target.value)}
      />
      <Button type="submit">
        {send}
        <ArrowUp aria-hidden="true" />
      </Button>
    </form>
  );
}
