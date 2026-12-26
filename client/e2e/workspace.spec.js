import { test, expect } from "@playwright/test";
Object.assign(process.env, {
  NODE_ENV: "test",
  PORT: "5087",
  CLIENT_URL: "http://127.0.0.1:5087",
  EMAIL_DRIVER: "test",
  STORAGE_DRIVER: "local",
  MONGODB_URI: "",
  GEMINI_API_KEY: "",
});
let mailbox, drain, shutdown;
test.beforeAll(async () => {
  ({ shutdown } = await import("../../backend/src/server.js"));
  ({ mailbox, drain } = await import("../../backend/src/mail.js"));
  await (await import("../../backend/database/seeds/seed.js")).seed();
});
test.afterAll(async () => {
  await shutdown?.();
});
test("register, verify, reset and sign in", async ({ page }) => {
  const email = "new@example.org",
    pass = "Testing!12345";
  const enter = (key, value) => page.locator("#" + key).fill(value);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("/register");
  await enter("name", "नई");
  await enter("email", email);
  await enter("password", pass);
  await enter("confirmPassword", pass);
  await click("Create account");
  await expect(page.getByText("Check your inbox")).toBeVisible();
  await drain();
  await page.goto(mailbox.at(-1).verification_url);
  await click("Verify email");
  await page.waitForURL("**/login");
  await enter("email", email);
  await enter("password", pass);
  await click("Log in");
  await expect(page.getByText("Create workspace")).toBeVisible();
  await page.goto("/forgot-password");
  await enter("email", email);
  await click("Send reset link");
  await expect.poll(() => mailbox.at(-1)?.purpose).toBe("reset");
  await page.goto(mailbox.at(-1).reset_url);
  await enter("password", pass + "A");
  await enter("confirmPassword", pass + "A");
  await click("Reset password");
  await page.waitForURL("**/login");
  await enter("email", email);
  await enter("password", pass + "A");
  await click("Log in");
  await expect(page.getByText("Create workspace")).toBeVisible();
});
test("workspace routes, responsive layout and theme", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("/");
  await expect(page.getByText("Get Started Free")).toBeVisible();
  await page.waitForTimeout(750);
  await page.screenshot({ path: "docs/landing.png" });
  await page.goto("/login");
  await page.locator("#email").fill("priyanshu@demo.invalid");
  await page.locator("#password").fill("CloudDemo!2026");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("Welcome back, Priyanshu")).toBeVisible();
  await page.waitForTimeout(750);
  await page.screenshot({ path: "docs/dashboard.png" });
  await page.getByRole("button", { name: "Toggle theme" }).click();
  await expect(page.locator("html")).toHaveClass("light");
  for (const width of [1440, 1024, 768, 375]) {
    await page.setViewportSize({ width, height: 900 });
    for (const label of [
      "Dashboard",
      "My Cloud",
      "AI Assistant",
      "Team Chat",
      "Catch-Up",
      "Task Manager",
      "Knowledge Center",
      "DevOps Center",
      "Analytics",
      "Recycle Bin",
      "Settings",
    ]) {
      if (width < 1024)
        await page.getByRole("button", { name: "Menu", exact: true }).click();
      await page
        .locator('aside a[title="' + label + '"]')
        .first()
        .click();
      await expect(page.locator("main h1").first()).toContainText(
        label === "Dashboard" ? "Welcome" : label,
      );
      await page.waitForTimeout(100);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      if (overflow > 1)
        errors.push(label + " " + width + " overflow " + overflow);
    }
  }
  expect(errors).toEqual([]);
});
test("upload, search, cite, discuss and approve a task", async ({ page }) => {
  await page.goto("/login");
  await page.locator("#email").fill("priyanshu@demo.invalid");
  await page.locator("#password").fill("CloudDemo!2026");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await click("Log in");
  await expect(page.getByText("Welcome back, Priyanshu")).toBeVisible();
  await page.getByText("Upload file", { exact: true }).click();
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "Decision.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("The test product is amethyst."),
    });
  await expect(
    page.getByRole("heading", { name: "Decision.md" }),
  ).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Filter results").fill("amethyst");
  await page.locator("dialog a").filter({ hasText: "Decision.md" }).click();
  await expect(page.getByText("The test product is amethyst.")).toBeVisible();
  await page.locator('aside a[title="AI Assistant"]').click();
  await page.getByPlaceholder("Ask about your documents").fill("amethyst");
  await click("Ask Nest AI");
  await expect(
    page.locator("summary").filter({ hasText: "Decision.md" }),
  ).toBeVisible();
  await page.locator('aside a[title="Team Chat"]').click();
  await page
    .getByPlaceholder("Message or /help")
    .fill("Please complete the smoke test");
  await click("Send");
  await page
    .getByText("Please complete the smoke test", { exact: true })
    .locator("..")
    .getByText("Review suggested task")
    .click();
  await page.locator("form input[type=checkbox]").check();
  await click("Confirm task");
  await expect(
    page.getByRole("button", {
      name: "Please complete the smoke test",
      exact: true,
    }),
  ).toBeVisible();
  await page.waitForLoadState("networkidle");
});
