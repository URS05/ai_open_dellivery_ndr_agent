import { Languages, PackageCheck, ShieldCheck, Zap } from "lucide-react";
import { useState, type FormEvent } from "react";
import { token } from "@/api/client";
import { login } from "@/api/endpoints";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const PROMISES = [
  [Zap, "Customers hear from us while the parcel can still be saved"],
  [Languages, "In English, Hinglish, Hindi and Tamil"],
  [ShieldCheck, "Nothing is changed without a yes, and STOP means stop"],
] as const;

const FIELDS = [
  ["email", "Email", "username"],
  ["password", "Password", "current-password"],
] as const;

export function SignIn({ onDone }: { onDone: () => void }) {
  const [draft, setDraft] = useState({ email: "", password: "" });
  const [failed, setFailed] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      token.save((await login(draft.email, draft.password)).token);
      setFailed(false);
      onDone();
    } catch {
      setFailed(true);
    }
  }
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section aria-label="About" className="flex flex-col justify-between gap-10 bg-sidebar p-8 text-white lg:p-14">
        <p className="flex items-center gap-2 text-lg font-extrabold">
          <PackageCheck aria-hidden="true" className="text-[#7ee0b5]" />
          Delivery Saathi
        </p>
        <div>
          <p className="max-w-md text-4xl font-extrabold tracking-tight">
            Failed deliveries, rescued before they go back.
          </p>
          <ul className="mt-8 flex flex-col gap-4">
            {PROMISES.map(([Icon, text]) => (
              <li key={text} className="flex items-center gap-3 text-white/85">
                <Icon aria-hidden="true" className="size-5 shrink-0 text-[#7ee0b5]" />
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-white/60">NDR rescue desk</p>
      </section>
      <div className="grid place-items-center bg-card p-6">
        <form onSubmit={submit} className="rise flex w-full max-w-sm flex-col gap-4">
          <div>
            <h1 className="text-2xl font-extrabold">Welcome back</h1>
            <p className="text-muted-foreground">Sign in to the rescue desk.</p>
          </div>
          {FIELDS.map(([name, label, complete]) => (
            <label key={name} className="flex flex-col gap-1.5 text-sm font-semibold">
              {label}
              <Input
                type={name}
                autoComplete={complete}
                value={draft[name]}
                onChange={(event) => setDraft({ ...draft, [name]: event.target.value })}
              />
            </label>
          ))}
          {failed && (
            <p role="alert" className="text-sm text-destructive">
              Email or password is wrong.
            </p>
          )}
          <Button type="submit">Sign in</Button>
        </form>
      </div>
    </main>
  );
}
