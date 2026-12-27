import { useState } from "react";
import { token } from "../api";

export function SignIn({ onDone }: { onDone: () => void }) {
  const [value, setValue] = useState("");
  return (
    <main className="signin">
      <h1>Rescue board</h1>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          token.save(value);
          onDone();
        }}
      >
        <label htmlFor="token">Desk token</label>
        <input
          id="token"
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <button type="submit">Open the board</button>
      </form>
    </main>
  );
}
