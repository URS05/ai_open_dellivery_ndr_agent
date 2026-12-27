import { MotionConfig } from "motion/react";
import { lazy, Suspense } from "react";
import type { Person } from "@/api/types";
import { Chat } from "@/features/chat/Chat";
import { Inbox } from "@/features/inbox/Inbox";
import { System } from "@/features/system/System";
import { Team } from "@/features/team/Team";
import { useRoute } from "@/hooks/useRoute";
import { Shell } from "./Shell";

const Overview = lazy(() => import("@/features/overview/Overview"));
const Insights = lazy(() => import("@/features/insights/Insights"));

function screen(page: string, id: string, me: Person) {
  if (page === "inbox") return <Inbox id={id} me={me} />;
  if (page === "insights") return <Insights />;
  if (page === "team") return <Team me={me} />;
  if (page === "system") return <System />;
  return <Overview me={me} />;
}

function Routes() {
  const { page, id } = useRoute();
  if (page === "chat" && id) return <Chat key={id} token={id} />;
  return (
    <Shell page={page}>
      {(me) => (
        <Suspense fallback={<p className="p-8">Loading</p>}>{screen(page, id, me)}</Suspense>
      )}
    </Shell>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Routes />
    </MotionConfig>
  );
}
