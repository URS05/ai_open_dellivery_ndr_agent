import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "./App";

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
  opened_at: new Date().toISOString(),
};
const message = { direction: "outbound", text: "नमस्ते", at: new Date().toISOString() };
const detail = { ...summary, messages: [message], change: null };
const chat = {
  awb_tail: "0042",
  brand: "Plum",
  language: "hi",
  messages: [message],
  suggestions: ["हाँ", "नहीं"],
};

const me = { email: "asha@test.in", name: "Asha Admin", role: "admin" };

function serve(extra: Record<string, unknown>) {
  const routes: Record<string, unknown> = { "GET /api/ops/me": me, ...extra };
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

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

test("the desk asks people to sign in with their own account", async () => {
  const fetch = serve({ "POST /api/auth/login": { token: "t1" }, "GET /api/ops/me": undefined });
  open("#/");
  await userEvent.type(await screen.findByLabelText("Email"), "asha@test.in");
  await userEvent.type(screen.getByLabelText("Password"), "secret-password");
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(fetch.mock.calls.some(([path]) => path === "/api/auth/login")).toBe(true);
  expect(sessionStorage.getItem("desk-token")).toBe("t1");
});

test("the copied chat link is the signed one", async () => {
  const written = vi.fn(async () => {});
  serve({ "GET /api/ops/cases/c1": { ...detail, chat_token: "signed-abc" } });
  open("#/case/c1");
  const button = await screen.findByRole("button", { name: "Copy customer chat link" });
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: written },
    configurable: true,
  });
  await userEvent.click(button);
  expect(written).toHaveBeenCalledWith(`${window.location.origin}/#/chat/signed-abc`);
});

test("the board sorts parcels into lanes", async () => {
  serve({
    "GET /api/ops/cases": [summary, { ...summary, id: "c2", awb_tail: "0077", lane: "needs_you" }],
  });
  open("#/");
  const needsYou = await screen.findByRole("region", { name: /needs you/i });
  expect(await within(needsYou).findByText("0077")).toBeTruthy();
  expect(within(needsYou).queryByText("0042")).toBeNull();
});

test("the desk can reply only after taking over", async () => {
  serve({
    "GET /api/ops/cases/c1": detail,
    "POST /api/ops/cases/c1/takeover": { ...detail, status: "human_takeover" },
  });
  open("#/case/c1");
  const button = await screen.findByRole("button", { name: "Take over" });
  expect(screen.queryByLabelText("Reply to customer")).toBeNull();
  await userEvent.click(button);
  expect(await screen.findByLabelText("Reply to customer")).toBeTruthy();
});

test("the label says when a change still needs a yes", async () => {
  const change = { kind: "reattempt", state: "awaiting_yes", details: { slot: "evening" } };
  serve({ "GET /api/ops/cases/c1": { ...detail, change } });
  open("#/case/c1");
  expect(await screen.findByText("Waiting for yes")).toBeTruthy();
});

test("the customer replies with one tap in their own language", async () => {
  const fetch = serve({
    "GET /api/chat/c1": chat,
    "POST /api/chat/c1/messages": { ...chat, suggestions: [] },
  });
  open("#/chat/c1");
  expect((await screen.findByText("नमस्ते")).getAttribute("lang")).toBe("hi");
  await userEvent.click(screen.getByRole("button", { name: "हाँ" }));
  expect(fetch.mock.calls.at(-1)?.[1]?.body).toBe(JSON.stringify({ text: "हाँ" }));
});

test("stopping messages asks once and sends STOP", async () => {
  const fetch = serve({ "GET /api/chat/c1": chat, "POST /api/chat/c1/messages": chat });
  vi.stubGlobal("confirm", () => true);
  open("#/chat/c1");
  await userEvent.click(await screen.findByRole("button", { name: "संदेश बंद करें" }));
  expect(fetch.mock.calls.at(-1)?.[1]?.body).toBe(JSON.stringify({ text: "STOP" }));
});

test("moving from a case to its chat shows the chat", async () => {
  Element.prototype.scrollIntoView = () => Promise.resolve();
  serve({ "GET /api/ops/cases/c1": detail, "GET /api/chat/c1": chat });
  open("#/case/c1");
  await screen.findByRole("button", { name: "Take over" });
  window.location.hash = "#/chat/c1";
  expect(await screen.findByRole("button", { name: "हाँ" })).toBeTruthy();
});

test("each message is tagged with the language it is written in", async () => {
  const english = { ...message, text: "Hello, this is Dellivery." };
  serve({ "GET /api/chat/c1": { ...chat, messages: [english, message] } });
  open("#/chat/c1");
  expect((await screen.findByText(english.text)).getAttribute("lang")).toBe("en");
  expect(screen.getByText("नमस्ते").getAttribute("lang")).toBe("hi");
});

test("the transcript is a live region that keeps its list", async () => {
  serve({ "GET /api/chat/c1": chat });
  open("#/chat/c1");
  const log = await screen.findByRole("log", { name: "Conversation" });
  expect(within(log).getByRole("list")).toBeTruthy();
});

test("the customer can pick a language", async () => {
  const english = { ...chat, language: "en", suggestions: ["Yes", "No"] };
  const fetch = serve({ "GET /api/chat/c1": chat, "POST /api/chat/c1/language": english });
  open("#/chat/c1");
  await userEvent.selectOptions(await screen.findByRole("combobox"), "en");
  expect(fetch.mock.calls.at(-1)?.[1]?.body).toBe(JSON.stringify({ language: "en" }));
  expect(await screen.findByRole("button", { name: "Stop messages" })).toBeTruthy();
});

test("the chat controls follow the chosen language", async () => {
  serve({ "GET /api/chat/c1": chat });
  open("#/chat/c1");
  expect(await screen.findByRole("button", { name: "संदेश बंद करें" })).toBeTruthy();
});

const numbers = {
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

test("the board shows rescues and cost", async () => {
  serve({ "GET /api/ops/cases": [summary], "GET /api/ops/metrics": numbers });
  open("#/");
  const strip = await screen.findByRole("region", { name: "Numbers so far" });
  expect(within(strip).getByText("Rescued")).toBeTruthy();
  expect(within(strip).getByText("₹0.50")).toBeTruthy();
});

test("the board can be searched and filtered", async () => {
  const other = { ...summary, id: "c2", awb_tail: "0077", language: "ta" };
  serve({ "GET /api/ops/cases": [summary, other] });
  open("#/");
  await userEvent.type(await screen.findByLabelText("Find a parcel"), "77");
  expect(screen.queryByText("0042")).toBeNull();
  await userEvent.clear(screen.getByLabelText("Find a parcel"));
  await userEvent.selectOptions(screen.getByLabelText("Language"), "hi");
  expect(screen.queryByText("0077")).toBeNull();
  expect(screen.getByText("0042")).toBeTruthy();
});

test("the parcel view shows its history and can close a taken case", async () => {
  const taken = {
    ...detail,
    status: "human_takeover",
    timeline: [{ kind: "taken_over", at: new Date().toISOString() }],
  };
  const fetch = serve({
    "GET /api/ops/cases/c1": taken,
    "POST /api/ops/cases/c1/close": taken,
  });
  open("#/case/c1");
  expect(await screen.findByText("Desk took over")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Close case" }));
  expect(fetch.mock.calls.some(([path]) => path === "/api/ops/cases/c1/close")).toBe(true);
});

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

test("the sidebar leads to every desk page and signs out", async () => {
  sessionStorage.setItem("desk-token", "t1");
  serve({ "GET /api/ops/cases": [summary] });
  open("#/");
  const nav = await screen.findByRole("navigation", { name: "Desk" });
  for (const name of ["Board", "Insights", "Team", "System"]) {
    expect(within(nav).getByRole("link", { name })).toBeTruthy();
  }
  await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(sessionStorage.getItem("desk-token")).toBe("");
});

test("an open parcel shows how long is left before it is late", async () => {
  const opened_at = new Date(Date.now() - 90 * 60 * 1000).toISOString();
  serve({ "GET /api/ops/cases": [{ ...summary, opened_at }] });
  open("#/");
  expect(await screen.findByText("30 min left")).toBeTruthy();
});

test("insights show the funnel, the trend as a table and the openings compared", async () => {
  const fetch = serve({
    "GET /api/ops/analytics?days=30": report,
    "GET /api/ops/analytics?days=7": report,
  });
  open("#/insights");
  const funnel = await screen.findByRole("region", { name: "Funnel" });
  expect(within(funnel).getByText("60%")).toBeTruthy();
  const trend = screen.getByRole("region", { name: "Day by day" });
  expect(within(trend).getByRole("table")).toBeTruthy();
  const openings = screen.getByRole("region", { name: "Opening messages" });
  expect(within(openings).getByText("75%")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "7 days" }));
  expect(fetch.mock.calls.some(([path]) => path === "/api/ops/analytics?days=7")).toBe(true);
});

test("an admin can add a colleague", async () => {
  const fetch = serve({ "GET /api/ops/users": [me], "POST /api/ops/users": me });
  open("#/team");
  await userEvent.type(await screen.findByLabelText("Name"), "Ravi");
  await userEvent.type(screen.getByLabelText("Email"), "ravi@test.in");
  await userEvent.type(screen.getByLabelText("Password"), "a-long-password");
  await userEvent.selectOptions(screen.getByLabelText("Role"), "supervisor");
  await userEvent.click(screen.getByRole("button", { name: "Add person" }));
  const sent = fetch.mock.calls.find(([, init]) => init?.method === "POST");
  expect(JSON.parse(String(sent?.[1]?.body)).role).toBe("supervisor");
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

test("a supervisor books a delivery from the desk", async () => {
  const taken = { ...detail, status: "human_takeover" };
  const fetch = serve({
    "GET /api/ops/cases/c1": taken,
    "POST /api/ops/cases/c1/action": taken,
    "GET /api/ops/users": [me],
  });
  open("#/case/c1");
  await userEvent.type(await screen.findByLabelText("Delivery day"), "2026-12-28");
  await userEvent.click(screen.getByRole("button", { name: "Run action" }));
  const sent = fetch.mock.calls.find(([path]) => path === "/api/ops/cases/c1/action");
  expect(JSON.parse(String(sent?.[1]?.body))).toEqual({
    kind: "reattempt",
    date: "2026-12-28",
    slot: "morning",
  });
});

test("an operator gets no desk actions and can only take a case for themselves", async () => {
  const fetch = serve({
    "GET /api/ops/me": { ...me, role: "operator" },
    "GET /api/ops/cases/c1": { ...detail, status: "human_takeover" },
    "POST /api/ops/cases/c1/assign": detail,
  });
  open("#/case/c1");
  await userEvent.click(await screen.findByRole("button", { name: "Assign to me" }));
  const sent = fetch.mock.calls.find(([path]) => path === "/api/ops/cases/c1/assign");
  expect(JSON.parse(String(sent?.[1]?.body))).toEqual({ email: me.email });
  expect(screen.queryByRole("button", { name: "Run action" })).toBeNull();
});

test("a message that could not be sent stays in the box with a warning", async () => {
  serve({ "GET /api/chat/c1": chat });
  open("#/chat/c1");
  const box = await screen.findByPlaceholderText("संदेश लिखें");
  await userEvent.type(box, "kal{Enter}");
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect((box as HTMLInputElement).value).toBe("kal");
});

test("a case without a customer link offers no copy button", async () => {
  serve({ "GET /api/ops/cases/c1": { ...detail, chat_token: null } });
  open("#/case/c1");
  await screen.findByRole("button", { name: "Take over" });
  expect(screen.queryByRole("button", { name: "Copy customer chat link" })).toBeNull();
});
