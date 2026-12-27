import { readFileSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const file = new URL("../.env", import.meta.url);
for (const line of readFileSync(file, "utf8").split("\n")) {
  const at = line.indexOf("=");
  if (at > 0) process.env[line.slice(0, at)] ||= line.slice(at + 1);
}

export default defineConfig({
  testDir: "e2e",
  timeout: 180_000,
  expect: { timeout: 45_000 },
  workers: 1,
  use: {
    contextOptions: { reducedMotion: "reduce" },
    baseURL: process.env.APP_URL ?? "http://localhost:8000",
    channel: "chrome",
    screenshot: "only-on-failure",
  },
});
