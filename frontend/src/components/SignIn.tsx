import { useState, type FormEvent } from "react";
import { request, token } from "../api";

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
    <main className="signin">
      <h1>Rescue board</h1>
      <form onSubmit={submit}>
        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {failed && <p role="alert">Email or password is wrong.</p>}
        <button type="submit">Sign in</button>
      </form>
    </main>
  );
}
