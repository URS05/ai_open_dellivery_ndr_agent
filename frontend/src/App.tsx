import { useEffect, useState } from "react";
import { Board } from "./pages/Board";
import { CaseView } from "./pages/CaseView";
import { Chat } from "./pages/Chat";

export function App() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => setHash(window.location.hash);
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const [, page, id] = hash.split("/");
  if (page === "chat" && id) return <Chat key={id} id={id} />;
  if (page === "case" && id) return <CaseView key={id} id={id} />;
  return <Board />;
}
