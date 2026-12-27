import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "./app/App";

const now = new Date().toISOString();
const me = { email: "asha@test.in", name: "Asha Admin", role: "admin" };
const summary = {
  id: "c1",
  awb_tail: "0042",
  brand: "Plum",
  cod_amount: 749,
  reason_code: "ADDRESS_ISSUE",
  language: "hi",
  status: "awaiting_customer",
  outcome: null,
  lane: "talking",
  opened_at: now,
  last_at: now,
  preview: "नमस्ते",
  assignee: null,
};
const urgent = { ...summary, id: "c2", awb_tail: "0077", lane: "needs_you", language: "ta" };
const message = { direction: "outbound", text: "नमस्ते", at: now };
const detail = { ...summary, messages: [message], change: null, timeline: [], chat_token: "signed-abc" };
const taken = { ...detail, status: "human_takeover", lane: "needs_you" };
const chat = {
  awb_tail: "0042",
  brand: "Plum",
  language: "hi",
  languages: ["en", "hi"],
  messages: [message],
  suggestions: ["हाँ", "नहीं"],
};
const metrics = {
  total: 8,
  replied: 5,
  booked: 3,
  needs_desk: 1,
  rescued: 2,
  contacted_in_30_min: 6,
  median_resolve_minutes: 42,
  cost_per_booking_inr: 0.5,
  cost_per_rescue_inr: 0.75,
};
const report = {
  funnel: { opened: 10, replied: 6, booked: 4, delivered: 1 },
  daily: [{ day: "2026-12-27", opened: 10, booked: 4, closed: 2 }],
  reasons: [{ name: "ADDRESS_ISSUE", total: 10, booked: 4 }],
  languages: [{ name: "ta", total: 10, booked: 4 }],
  variants: [
    { name: "A", total: 4, booked: 1 },
    { name: "B", total: 4, booked: 3 },
  ],
};

function serve(extra: Record<string, unknown> = {}) {
  const routes: Record<string, unknown> = {
    "GET /api/ops/me": me,
    "GET /api/ops/cases": [summary, urgent],
    "GET /api/ops/cases/c1": detail,
    "GET /api/ops/users": [me],
    "GET /api/ops/metrics": metrics,
    "GET /api/ops/analytics?days=7": report,
    "GET /api/ops/analytics?days=30": report,
    "GET /api/chat/c1": chat,
    ...extra,
  };
  const fetch = vi.fn(async (path: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${path}`;
    return routes[key] !== undefined
      ? new Response(JSON.stringify(routes[key]))
      : new Response("{}", { status: 401 });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

function open(hash: string) {
  window.location.hash = hash;
  render(<App />);
}

const sent = (fetch: ReturnType<typeof serve>, path: string) => {
  const call = fetch.mock.calls.find(([url, init]) => url === path && init?.method === "POST");
  return call && JSON.parse(String(call[1]?.body ?? "{}"));
};

const press = async (name: string) =>
  userEvent.click(await screen.findByRole("button", { name }));

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

test("the desk asks people to sign in with their own account", async () => {
  const fetch = serve({ "GET /api/ops/me": undefined, "POST /api/auth/login": { token: "t1" } });
  open("#/");
  await userEvent.type(await screen.findByLabelText("Email"), "asha@test.in");
  await userEvent.type(screen.getByLabelText("Password"), "secret-password");
  await press("Sign in");
  expect(sent(fetch, "/api/auth/login").email).toBe("asha@test.in");
  expect(sessionStorage.getItem("desk-token")).toBe("t1");
});

test("the sidebar leads to every page, counts waiting parcels and signs out", async () => {
  sessionStorage.setItem("desk-token", "t1");
  serve();
  open("#/");
  const nav = await screen.findByRole("navigation", { name: "Desk" });
  for (const name of [/Control tower/, /Inbox/, /Insights/, /Team/, /System/]) {
    expect(within(nav).getByRole("link", { name })).toBeTruthy();
  }
  expect(await within(nav).findByText("1 waiting")).toBeTruthy();
  await press("Sign out");
  expect(sessionStorage.getItem("desk-token")).toBe("");
});

test("the control tower shows the numbers and what needs attention", async () => {
  serve();
  open("#/");
  const numbers = await screen.findByRole("region", { name: "Numbers so far" });
  expect(await within(numbers).findByText("Rescued")).toBeTruthy();
  expect(within(numbers).getByText("₹0.50")).toBeTruthy();
  const attention = screen.getByRole("region", { name: "Needs attention" });
  const links = await within(attention).findAllByRole("link", { name: /Parcel/ });
  expect(links[0].getAttribute("href")).toBe("#/inbox/c2");
});

test("the inbox opens on the queue that needs the desk and switches queues", async () => {
  serve();
  open("#/inbox");
  const list = await screen.findByRole("region", { name: "Parcels" });
  expect(await within(list).findByRole("link", { name: /0077/ })).toBeTruthy();
  expect(within(list).queryByRole("link", { name: /0042/ })).toBeNull();
  await press("Talking 1");
  expect(within(list).getByRole("link", { name: /0042/ })).toBeTruthy();
});

test("the inbox can be searched and filtered", async () => {
  serve({ "GET /api/ops/cases": [summary, { ...summary, id: "c3", awb_tail: "0099", language: "ta" }] });
  open("#/inbox");
  await screen.findByRole("link", { name: /0099/ });
  await userEvent.type(screen.getByLabelText("Find a parcel"), "99");
  expect(screen.queryByRole("link", { name: /0042/ })).toBeNull();
  await userEvent.clear(screen.getByLabelText("Find a parcel"));
  await userEvent.selectOptions(screen.getByLabelText("Language"), "hi");
  expect(screen.queryByRole("link", { name: /0099/ })).toBeNull();
  expect(screen.getByRole("link", { name: /0042/ })).toBeTruthy();
});

test("an open parcel shows how long is left before it is late", async () => {
  const opened_at = new Date(Date.now() - 90 * 60 * 1000).toISOString();
  serve({ "GET /api/ops/cases": [{ ...urgent, opened_at }] });
  open("#/inbox");
  expect(await screen.findByText("30 min left")).toBeTruthy();
});

test("history sits inside the conversation in time order", async () => {
  const events = [{ kind: "taken_over", actor: "Asha Admin", at: now }];
  serve({ "GET /api/ops/cases/c1": { ...detail, timeline: events } });
  open("#/inbox/c1");
  const log = await screen.findByRole("log", { name: "Conversation" });
  expect(await within(log).findByText("Desk took over by Asha Admin")).toBeTruthy();
});

test("the desk can reply only after taking over", async () => {
  serve({ "POST /api/ops/cases/c1/takeover": taken });
  open("#/inbox/c1");
  const button = await screen.findByRole("button", { name: "Take over" });
  expect(screen.queryByLabelText("Reply to customer")).toBeNull();
  await userEvent.click(button);
  expect(await screen.findByLabelText("Reply to customer")).toBeTruthy();
});

test("a taken case can be closed", async () => {
  const fetch = serve({
    "GET /api/ops/cases/c1": taken,
    "POST /api/ops/cases/c1/close": taken,
  });
  open("#/inbox/c1");
  await press("Close case");
  expect(sent(fetch, "/api/ops/cases/c1/close")).toEqual({});
});

test("the profile says when a change still needs a yes", async () => {
  const change = { kind: "reattempt", state: "awaiting_yes", details: { slot: "evening" } };
  serve({ "GET /api/ops/cases/c1": { ...detail, change } });
  open("#/inbox/c1");
  expect(await screen.findByText("Waiting for yes")).toBeTruthy();
});

test("the copied chat link is the signed one, and absent without one", async () => {
  const written = vi.fn(async () => {});
  serve();
  open("#/inbox/c1");
  const button = await screen.findByRole("button", { name: "Copy customer chat link" });
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: written },
    configurable: true,
  });
  await userEvent.click(button);
  expect(written).toHaveBeenCalledWith(`${window.location.origin}/#/chat/signed-abc`);
  cleanup();
  serve({ "GET /api/ops/cases/c1": { ...detail, chat_token: null } });
  open("#/inbox/c1");
  await screen.findByRole("button", { name: "Take over" });
  expect(screen.queryByRole("button", { name: "Copy customer chat link" })).toBeNull();
});

test("a supervisor books a delivery from the desk", async () => {
  const fetch = serve({
    "GET /api/ops/cases/c1": taken,
    "POST /api/ops/cases/c1/action": taken,
  });
  open("#/inbox/c1");
  await userEvent.type(await screen.findByLabelText("Delivery day"), "2026-12-28");
  await press("Run action");
  expect(sent(fetch, "/api/ops/cases/c1/action")).toEqual({
    kind: "reattempt",
    date: "2026-12-28",
    slot: "morning",
  });
});

test("an operator gets no desk actions and can only take a case for themselves", async () => {
  const fetch = serve({
    "GET /api/ops/me": { ...me, role: "operator" },
    "GET /api/ops/cases/c1": taken,
    "POST /api/ops/cases/c1/assign": detail,
  });
  open("#/inbox/c1");
  await press("Assign to me");
  expect(sent(fetch, "/api/ops/cases/c1/assign")).toEqual({ email: me.email });
  expect(screen.queryByRole("button", { name: "Run action" })).toBeNull();
});

test("insights show the funnel, the trend as a table and the openings compared", async () => {
  const fetch = serve();
  open("#/insights");
  const funnel = await screen.findByRole("region", { name: "Funnel" });
  expect(await within(funnel).findByText("60%")).toBeTruthy();
  const trend = screen.getByRole("region", { name: "Day by day" });
  expect(within(trend).getByRole("table")).toBeTruthy();
  const openings = screen.getByRole("region", { name: "Opening messages" });
  expect(within(openings).getByText("75%")).toBeTruthy();
  await press("7 days");
  expect(fetch.mock.calls.some(([path]) => path === "/api/ops/analytics?days=7")).toBe(true);
});

test("an admin can add a colleague", async () => {
  const fetch = serve({ "POST /api/ops/users": me });
  open("#/team");
  await userEvent.type(await screen.findByLabelText("Name"), "Ravi");
  await userEvent.type(screen.getByLabelText("Email"), "ravi@test.in");
  await userEvent.type(screen.getByLabelText("Password"), "a-long-password");
  await userEvent.click(screen.getByRole("radio", { name: /Supervisor/ }));
  await press("Add person");
  expect(sent(fetch, "/api/ops/users").role).toBe("supervisor");
  expect(await screen.findByText("Ravi can now sign in.")).toBeTruthy();
});

test("the system page says what needs attention", async () => {
  serve({
    "GET /api/ops/health": {
      channel: "web",
      model_providers: [],
      unknown_writes: 2,
      failed_writes: 0,
      pending_opt_outs: 0,
      unsent_messages: 0,
      last_case_at: null,
    },
  });
  open("#/system");
  expect(await screen.findByText("2 need checking")).toBeTruthy();
});

test("the customer replies with one tap in their own language", async () => {
  const fetch = serve({ "POST /api/chat/c1/messages": { ...chat, suggestions: [] } });
  open("#/chat/c1");
  expect((await screen.findByText("नमस्ते")).getAttribute("lang")).toBe("hi");
  await press("हाँ");
  expect(sent(fetch, "/api/chat/c1/messages")).toEqual({ text: "हाँ" });
});

test("stopping messages asks once and sends STOP", async () => {
  const fetch = serve({ "POST /api/chat/c1/messages": chat });
  vi.stubGlobal("confirm", () => true);
  open("#/chat/c1");
  await press("संदेश बंद करें");
  expect(sent(fetch, "/api/chat/c1/messages")).toEqual({ text: "STOP" });
});

test("moving from a parcel to its chat shows the chat", async () => {
  Element.prototype.scrollIntoView = () => Promise.resolve();
  serve();
  open("#/inbox/c1");
  await screen.findByRole("button", { name: "Take over" });
  window.location.hash = "#/chat/c1";
  expect(await screen.findByRole("button", { name: "हाँ" })).toBeTruthy();
});

test("each message is tagged with its language inside a live list", async () => {
  const english = { ...message, text: "Hello, this is Dellivery." };
  serve({ "GET /api/chat/c1": { ...chat, messages: [english, message] } });
  open("#/chat/c1");
  expect((await screen.findByText(english.text)).getAttribute("lang")).toBe("en");
  expect(screen.getByText("नमस्ते").getAttribute("lang")).toBe("hi");
  expect(within(screen.getByRole("log", { name: "Conversation" })).getByRole("list")).toBeTruthy();
});

test("the customer can pick a language and the controls follow", async () => {
  const english = { ...chat, language: "en", suggestions: ["Yes", "No"] };
  const fetch = serve({ "POST /api/chat/c1/language": english });
  open("#/chat/c1");
  await userEvent.selectOptions(await screen.findByRole("combobox"), "en");
  expect(sent(fetch, "/api/chat/c1/language")).toEqual({ language: "en" });
  expect(await screen.findByRole("button", { name: "Stop messages" })).toBeTruthy();
});

test("a message that could not be sent stays in the box with a warning", async () => {
  serve();
  open("#/chat/c1");
  const box = await screen.findByPlaceholderText("संदेश लिखें");
  await userEvent.type(box, "kal{Enter}");
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect((box as HTMLInputElement).value).toBe("kal");
});
