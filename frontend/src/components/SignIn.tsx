import { useState, type FormEvent } from "react";
import { request, token } from "@/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function SignIn({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [failed, setFailed] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      const session = await request<{ token: string }>("/api/auth/login", { email, password });
      token.save(session.token);
      setFailed(false);
      onDone();
    } catch {
      setFailed(true);
    }
  }
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <Card className="rise w-full max-w-sm p-6">
        <div>
          <h1 className="text-2xl font-bold">Rescue board</h1>
          <p className="text-sm text-muted-foreground">Failed deliveries, rescued before they return.</p>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-2">
          <label htmlFor="email">Email</label>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <label htmlFor="password">Password</label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {failed && (
            <p role="alert" className="text-destructive">
              Email or password is wrong.
            </p>
          )}
          <Button type="submit" className="mt-2">
            Sign in
          </Button>
        </form>
      </Card>
    </main>
  );
}
