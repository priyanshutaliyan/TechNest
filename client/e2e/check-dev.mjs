import { createServer } from "vite";
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
process.env.CLIENT_URL = "http://localhost:5175";
process.env.NODE_ENV = "development";
process.env.MONGODB_URI = "";
process.env.EMAIL_DRIVER = "test";
process.env.STORAGE_DRIVER = "local";
process.env.PORT = "5000";
process.env.GEMINI_API_KEY = "";
const { server } = await import("../../backend/src/server.js");
const { close } = await import("../../backend/database/db.js");
const vite = await createServer({
  root: "client",
  configLoader: "native",
  server: { strictPort: true, port: 5175 },
});
await vite.listen();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(e.message));
  await page.goto("http://localhost:5175/login");
  await page
    .locator("#email")
    .fill("priyanshu@demo.invalid", { timeout: 20000 });
  await page.locator("#password").fill("CloudDemo!2026");
  await page.getByRole("button", { name: "Log in" }).click();
  await page.getByText("Welcome back, Priyanshu").waitFor({ timeout: 12000 });
  assert.ok(page.url().includes("dashboard"));
  console.log("Local development smoke passed");
} finally {
  await browser.close();
  await vite.close();
  server.close();
  await close();
}
