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

function serve(routes: Record<string, unknown>) {
  const fetch = vi.fn(async (path: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${path}`;
    return key in routes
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
  const fetch = serve({ "POST /api/auth/login": { token: "t1" } });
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
  expect(within(needsYou).getByText("0077")).toBeTruthy();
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
  model_cost_per_booking_inr: 0.5,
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
