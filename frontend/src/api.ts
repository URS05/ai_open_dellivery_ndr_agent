export type Message = { direction: "inbound" | "outbound"; text: string; at: string };

export type Summary = {
  id: string;
  awb_tail: string;
  brand: string;
  cod_amount: number;
  reason_code: string;
  language: string;
  status: string;
  outcome: string | null;
  lane: "needs_you" | "talking" | "booked" | "closed";
  opened_at: string;
  assignee?: string | null;
};

export type Change = {
  kind: "reattempt" | "address" | "payment-mode" | "rto";
  state: "awaiting_yes" | "written" | "unknown" | "rejected";
  details: Record<string, string>;
};

export type Detail = Summary & {
  messages: Message[];
  change: Change | null;
  timeline?: { kind: string; actor?: string; at: string }[];
  chat_token?: string | null;
};

export type Numbers = {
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

export type Person = { email: string; name: string; role: string; active?: boolean };

type Group = { name: string; total: number; booked: number };

export type Report = {
  funnel: Record<string, number>;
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

export type ChatData = {
  awb_tail: string;
  brand: string;
  language: string;
  languages?: string[];
  messages: Message[];
  suggestions: string[];
};

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`Request failed with status ${status}`);
  }
}

export const token = {
  read: () => sessionStorage.getItem("desk-token") ?? "",
  save: (value: string) => sessionStorage.setItem("desk-token", value),
};

export async function request<T>(path: string, body?: object, method = "GET"): Promise<T> {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (path.startsWith("/api/ops")) headers.set("Authorization", `Bearer ${token.read()}`);
  const response = await fetch(path, {
    method: body ? "POST" : method,
    headers,
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new ApiError(response.status);
  return response.json() as Promise<T>;
}
