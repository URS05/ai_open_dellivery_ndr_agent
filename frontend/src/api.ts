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
};

export type Change = {
  kind: "reattempt" | "address" | "payment-mode" | "rto";
  state: "awaiting_yes" | "written" | "unknown" | "rejected";
  details: Record<string, string>;
};

export type Detail = Summary & { messages: Message[]; change: Change | null };

export type ChatData = {
  awb_tail: string;
  brand: string;
  language: string;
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

export async function request<T>(path: string, text?: string, method = "GET"): Promise<T> {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (path.startsWith("/api/ops")) headers.set("Authorization", `Bearer ${token.read()}`);
  const body = text === undefined ? undefined : JSON.stringify({ text });
  const response = await fetch(path, {
    method: body ? "POST" : method,
    headers,
    body,
  });
  if (!response.ok) throw new ApiError(response.status);
  return response.json() as Promise<T>;
}
