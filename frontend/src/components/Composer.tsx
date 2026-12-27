import { useState, type FormEvent } from "react";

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
    <form className="composer" onSubmit={submit}>
      <input
        aria-label={label}
        placeholder={label}
        value={text}
        maxLength={2000}
        onChange={(event) => setText(event.target.value)}
      />
      <button type="submit">{send}</button>
    </form>
  );
}
