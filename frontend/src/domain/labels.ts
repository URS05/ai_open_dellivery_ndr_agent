import type { ActionKind, ChangeState, Lane, Role } from "@/api/types";

export type Tone = "urgent" | "waiting" | "good" | "info" | "neutral";

export const REASONS: Record<string, string> = {
  CUSTOMER_NOT_REACHABLE: "Could not reach them",
  ADDRESS_ISSUE: "Address problem",
  FUTURE_DELIVERY_REQUESTED: "Asked for later",
  CUSTOMER_REFUSED: "Refused at the door",
  COD_NOT_READY: "Cash not ready",
};

export const LANGUAGES: Record<string, string> = {
  en: "English",
  hinglish: "Hinglish",
  hi: "Hindi",
  ta: "Tamil",
};

export const LANES: Record<Lane, { title: string; empty: string; tone: Tone }> = {
  needs_you: { title: "Needs you", empty: "Nobody is waiting on the desk.", tone: "urgent" },
  talking: { title: "Talking", empty: "No open chats.", tone: "waiting" },
  booked: { title: "Booked", empty: "Booked rescues land here.", tone: "good" },
  closed: { title: "Closed", empty: "Returns, opt outs and polite closes.", tone: "neutral" },
};

export const LANE_ORDER = Object.keys(LANES) as Lane[];

export const isOpen = (lane: Lane) => lane === "needs_you" || lane === "talking";

export const ACTIONS: Record<ActionKind, string> = {
  reattempt: "Deliver again",
  address: "Change the address",
  "payment-mode": "Switch to online payment",
  rto: "Return to seller",
};

export const CHANGE_STATES: Record<ChangeState, { label: string; tone: Tone }> = {
  awaiting_yes: { label: "Waiting for yes", tone: "waiting" },
  written: { label: "Written to TMS", tone: "good" },
  unknown: { label: "Outcome unknown", tone: "urgent" },
  rejected: { label: "TMS said no", tone: "urgent" },
};

export const ROLES: Record<Role, string> = {
  operator: "Operator",
  supervisor: "Supervisor",
  admin: "Admin",
};

export const ROLE_HINTS: Record<Role, string> = {
  operator: "Works their own and unassigned parcels",
  supervisor: "Also assigns parcels and runs desk actions",
  admin: "Also adds and disables people",
};

export const canSupervise = (role: Role) => role !== "operator";

const EVENTS: Record<string, string> = {
  opened: "First message sent",
  reminded: "Reminder sent",
  handed_to_desk: "Handed to the desk",
  taken_over: "Desk took over",
  desk_replied: "Desk replied",
  handed_back: "Handed back to the agent",
  closed_by_desk: "Closed by the desk",
  closed_politely: "Closed politely",
  opted_out: "Customer opted out",
  delivered: "Delivered",
  assigned: "Owner changed",
  called: "Customer called",
  desk_action: "Desk ran an action",
};

const STEPS: Record<string, string> = {
  proposed: "Asked to confirm",
  written: "Written to TMS",
  unknown: "Outcome unknown",
  rejected: "TMS refused",
};

export function eventName(kind: string) {
  const [step, ...action] = kind.split("_");
  return EVENTS[kind] ?? `${STEPS[step] ?? step}: ${action.join(" ")}`;
}
