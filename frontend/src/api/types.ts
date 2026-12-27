export type Lane = "needs_you" | "talking" | "booked" | "closed";
export type Direction = "inbound" | "outbound";
export type ActionKind = "reattempt" | "address" | "payment-mode" | "rto";
export type ChangeState = "awaiting_yes" | "written" | "unknown" | "rejected";

export type Message = { direction: Direction; text: string; at: string };
export type TimelineEvent = { kind: string; actor?: string; at: string };
export type Change = { kind: ActionKind; state: ChangeState; details: Record<string, string> };

export type Summary = {
  id: string;
  awb_tail: string;
  brand: string;
  cod_amount: number;
  reason_code: string;
  language: string;
  status: string;
  outcome: string | null;
  lane: Lane;
  opened_at: string;
  last_at: string;
  preview: string;
  assignee: string | null;
};

export type Detail = Summary & {
  messages: Message[];
  change: Change | null;
  timeline: TimelineEvent[];
  chat_token: string | null;
};

export type Metrics = {
  total: number;
  replied: number;
  booked: number;
  needs_desk: number;
  rescued: number;
  contacted_in_30_min: number;
  median_resolve_minutes: number | null;
  cost_per_booking_inr: number | null;
  cost_per_rescue_inr: number | null;
};

type Group = { name: string; total: number; booked: number };

export type Report = {
  funnel: Record<"opened" | "replied" | "booked" | "delivered", number>;
  daily: { day: string; opened: number; booked: number; closed: number }[];
  reasons: Group[];
  languages: Group[];
  variants: Group[];
};

export type Health = {
  channel: string;
  model_providers: string[];
  unknown_writes: number;
  failed_writes: number;
  pending_opt_outs: number;
  unsent_messages: number;
  last_case_at: string | null;
};

export type Role = "operator" | "supervisor" | "admin";
export type Person = { email: string; name: string; role: Role; active?: boolean };
export type NewPerson = { name: string; email: string; password: string; role: Role };

export type ChatData = {
  awb_tail: string;
  brand: string;
  language: string;
  languages?: string[];
  messages: Message[];
  suggestions: string[];
};
