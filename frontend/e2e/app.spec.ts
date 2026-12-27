import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const TMS = process.env.TMS_BASE_URL ?? "https://d2fx6o52qv8n2b.cloudfront.net";
const account = { email: process.env.ADMIN_EMAIL!, password: process.env.ADMIN_PASSWORD! };
let auth: { authorization: string };
let key: string;
let events: { awb: string; reason_code: string; customer: { phone: string; preferred_language: string | null } }[] = [];
const used = new Set<string>();

async function tms(request: APIRequestContext, method: "get" | "post", path: string, data?: object) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const headers = key ? { authorization: `Bearer ${key}` } : undefined;
    const response = await request[method](TMS + path, { headers, data });
    if (response.ok()) return response.json();
    await new Promise((done) => setTimeout(done, 2000));
  }
  throw new Error(`TMS kept failing on ${path}`);
}

test.beforeAll(async ({ playwright }) => {
  const request = await playwright.request.newContext();
  key = (await tms(request, "post", "/v1/sandbox/tenants", { name: "ndr-e2e" })).api_key;
  const page = 2 + Math.floor(Math.random() * 30);
  events = (await tms(request, "get", `/v1/ndr?status=open&page=${page}&per_page=50`)).data;
  const app = await playwright.request.newContext({
    baseURL: process.env.APP_URL ?? "http://localhost:8000",
  });
  const session = await (await app.post("/api/auth/login", { data: account })).json();
  auth = { authorization: `Bearer ${session.token}` };
});

async function start(request: APIRequestContext, reason: string) {
  const event = events.find(
    (e) =>
      e.reason_code === reason &&
      !used.has(e.customer.phone) &&
      [null, "en"].includes(e.customer.preferred_language),
  )!;
  used.add(event.customer.phone);
  const response = await request.post("/api/eval/conversations", {
    data: { awb: event.awb, tms_api_key: key },
  });
  expect(response.ok()).toBeTruthy();
  const id = (await response.json()).conversation_id as string;
  const detail = await (await request.get(`/api/ops/cases/${id}`, { headers: auth })).json();
  return { id, awb: event.awb, chat: detail.chat_token as string };
}

const log = (page: Page) => page.getByRole("log");
const last = (page: Page) => log(page).locator("li.bubble").last();

async function openChat(page: Page, id: string) {
  await page.goto(`/#/chat/${id}`);
  await expect(last(page)).toBeVisible();
}

async function say(page: Page, text: string, reply: RegExp) {
  await page.locator(".composer input").fill(text);
  await page.locator(".composer button").click();
  await expect(last(page)).toContainText(reply);
}

async function accessible(page: Page) {
  const scan = await new AxeBuilder({ page }).analyze();
  expect(scan.violations.flatMap((v) => v.nodes.map((n) => `${v.id} ${n.html.slice(0, 140)} ${n.any[0]?.message ?? ""}`))).toEqual([]);
  await page.setViewportSize({ width: 320, height: 700 });
  const overflow = () => document.documentElement.scrollWidth - window.innerWidth;
  await expect.poll(() => page.evaluate(overflow), { timeout: 5000 }).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1280, height: 800 });
}

test("an English speaker stays in English and gets a new delivery booked", async ({
  page,
  request,
}) => {
  const { chat, awb } = await start(request, "CUSTOMER_NOT_REACHABLE");
  await openChat(page, chat);
  await say(page, "do you deliver on sunday?", /only help with this delivery|Which/);
  await say(page, "I can do tomorrow evening", /Should I book it\?/);
  await say(page, "tomorrow evening", /Should I book it\?/);
  await page.getByRole("button", { name: "Yes" }).click();
  await expect(last(page)).toContainText("Done. A new attempt is booked");
  const shipment = await tms(request, "get", `/v1/shipments/${awb}`);
  expect(shipment.status).toBe("REATTEMPT_SCHEDULED");
  await accessible(page);
});

test("the customer can switch language from the menu and by asking", async ({ page, request }) => {
  const { chat } = await start(request, "FUTURE_DELIVERY_REQUESTED");
  await openChat(page, chat);
  await page.getByRole("combobox").selectOption("hi");
  await expect(last(page)).toContainText("नमस्ते");
  await expect(page.getByRole("button", { name: "संदेश बंद करें" })).toBeVisible();
  await page.getByRole("combobox").selectOption("ta");
  await expect(last(page)).toContainText("வணக்கம்");
  await say(page, "english please", /Which day and time suits you/);
  await expect(page.getByRole("button", { name: "Stop messages" })).toBeVisible();
  await page.getByRole("combobox").selectOption("hinglish");
  await say(page, "I can do tomorrow evening", /Book kar doon/);
});

test("an address is corrected after the pincode is checked", async ({ page, request }) => {
  const { chat, awb } = await start(request, "ADDRESS_ISSUE");
  await openChat(page, chat);
  await say(page, "Flat 3, Park Road, near SBI ATM, pincode 999999", /cannot deliver to that/);
  await say(page, "pincode 560038", /Should I update it\?/);
  await say(page, "yes", /Your address is updated/);
  const shipment = await tms(request, "get", `/v1/shipments/${awb}`);
  expect(shipment.address.pincode).toBe("560038");
});

test("cash not ready becomes an online payment link", async ({ page, request }) => {
  const { chat } = await start(request, "COD_NOT_READY");
  await openChat(page, chat);
  await say(page, "give me a discount", /cannot offer discounts/);
  await page.getByRole("button", { name: "Pay online" }).click();
  await expect(last(page)).toContainText("Should I create a secure link");
  await say(page, "yes", /Pay using this secure link/);
  await expect(last(page).getByRole("link")).toBeVisible();
});

test("a refusal is confirmed before the parcel is returned", async ({ page, request }) => {
  const { chat, awb } = await start(request, "CUSTOMER_REFUSED");
  await openChat(page, chat);
  await say(page, "do not cancel it", /Which day|did not understand/);
  await say(page, "I never ordered this", /return this parcel/);
  await say(page, "yes", /returned to the seller/);
  expect((await tms(request, "get", `/v1/shipments/${awb}`)).status).toBe("RTO_CONFIRMED");
});

test("stop messages silences the conversation", async ({ page, request }) => {
  const { chat, awb } = await start(request, "CUSTOMER_NOT_REACHABLE");
  await openChat(page, chat);
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Stop messages" }).click();
  await expect(last(page)).toContainText("will not get any more messages");
  const before = await log(page).locator("li.bubble").count();
  await page.locator(".composer input").fill("hello");
  await page.locator(".composer button").click();
  await expect(log(page).locator("li.bubble")).toHaveCount(before + 1);
  expect((await tms(request, "get", `/v1/shipments/${awb}`)).opted_out).toBe(true);
});

test("the desk signs in, takes over, replies and hands back", async ({ page, request }) => {
  const { id, chat } = await start(request, "CUSTOMER_NOT_REACHABLE");
  await page.goto("/");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Good/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Needs attention" })).toBeVisible();
  await accessible(page);
  const desk = page.getByRole("navigation", { name: "Desk" });
  for (const name of ["Inbox", "Insights", "Team", "System"]) {
    await desk.getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(page.getByRole("main").getByRole("region").first()).toBeVisible();
    await accessible(page);
  }
  await page.goto(`/#/inbox/${id}`);
  await page.getByRole("button", { name: "Take over" }).click();
  await page.getByLabel("Reply to customer").fill("This is the desk.");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(last(page)).toContainText("This is the desk.");
  await accessible(page);
  await page.getByRole("button", { name: "Hand back to the agent" }).click();
  await expect(page.getByRole("button", { name: "Take over" })).toBeVisible();
  await openChat(page, chat);
  await expect(log(page)).toContainText("This is the desk.");
});

async function tabTo(page: Page, name: string) {
  const target = page.getByRole("button", { name, exact: true }).or(page.getByLabel(name, { exact: true }));
  for (let presses = 0; presses < 80; presses++) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((node) => node === document.activeElement)) return;
  }
  throw new Error(`${name} cannot be reached with the keyboard`);
}

test("a customer and the desk can work with only a keyboard", async ({ page, request }) => {
  const { chat } = await start(request, "CUSTOMER_NOT_REACHABLE");
  await openChat(page, chat);
  await tabTo(page, "Tomorrow evening");
  await page.keyboard.press("Enter");
  await expect(last(page)).toContainText("Should I book it?");
  await tabTo(page, "Yes");
  await page.keyboard.press("Enter");
  await expect(last(page)).toContainText("Done. A new attempt is booked");
  await page.goto("/");
  await tabTo(page, "Email");
  await page.keyboard.type(account.email);
  await tabTo(page, "Password");
  await page.keyboard.type(account.password);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: /Good/ })).toBeVisible();
  await page.goto("/#/inbox");
  await expect(page.getByRole("region", { name: "Parcels" })).toBeVisible();
  await tabTo(page, "Find a parcel");
  for (const [path, control] of [
    ["insights", "7 days"],
    ["team", "Add person"],
  ]) {
    await page.goto(`/#/${path}`);
    await expect(page.getByRole("button", { name: control })).toBeVisible();
    await tabTo(page, control);
  }
});
