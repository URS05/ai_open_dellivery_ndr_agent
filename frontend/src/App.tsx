import { MotionConfig } from "motion/react";
import { lazy, Suspense, useEffect, useState } from "react";
import { Shell } from "./components/Shell";
import { Board } from "./pages/Board";
import { CaseView } from "./pages/CaseView";
import { Chat } from "./pages/Chat";
import { System } from "./pages/System";
import { Team } from "./pages/Team";

const Insights = lazy(() => import("./pages/Insights").then((m) => ({ default: m.Insights })));

function Route() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => setHash(window.location.hash);
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const [, page = "", id] = hash.split("/");
  if (page === "chat" && id) return <Chat key={id} id={id} />;
  return (
    <Shell page={page === "case" ? "" : page}>
      {(me) => {
        if (page === "case" && id) return <CaseView key={id} id={id} me={me} />;
        if (page === "insights") {
          return (
            <Suspense fallback={<p>Loading insights</p>}>
              <Insights />
            </Suspense>
          );
        }
        if (page === "team") return <Team me={me} />;
        if (page === "system") return <System />;
        return <Board />;
      }}
    </Shell>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Route />
    </MotionConfig>
  );
}
