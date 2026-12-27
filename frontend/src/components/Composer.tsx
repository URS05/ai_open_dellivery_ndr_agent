import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Props = { label: string; send?: string; onSend: (text: string) => void };

export function Composer({ label, send = "Send", onSend }: Props) {
  const [text, setText] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    onSend(text.trim());
    setText("");
  }
  return (
    <form className="composer flex gap-2" onSubmit={submit}>
      <Input
        aria-label={label}
        placeholder={label}
        value={text}
        maxLength={2000}
        onChange={(event) => setText(event.target.value)}
      />
      <Button type="submit">{send}</Button>
    </form>
  );
}
