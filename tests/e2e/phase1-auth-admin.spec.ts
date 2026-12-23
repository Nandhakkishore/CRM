import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envPath);
}

const DEMO_PASSWORD = process.env.DEMO_USER_PASSWORD ?? "";
const ADMIN_EMAIL = process.env.DEMO_ADMIN_EMAIL ?? "admin@crm.local";
const MANAGER_EMAIL = process.env.DEMO_MANAGER_EMAIL ?? "manager@crm.local";
const EXEC_EMAIL = process.env.DEMO_EXEC_EMAIL ?? "exec1@crm.local";
const VIEWER_EMAIL = process.env.DEMO_VIEWER_EMAIL ?? "viewer@crm.local";

async function loginAs(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test.describe("Phase 1 Auth, Security Headers, RBAC & Responsive Shell", () => {
  test("unauthenticated visitors redirect to /login and API returns 401 with security headers", async ({
    page,
    request,
  }) => {
    const res = await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);

    const headers = res?.headers() ?? {};
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");

    const apiRes = await request.get("/api/admin/users");
    expect(apiRes.status()).toBe(401);
    expect(apiRes.headers()["cache-control"]).toContain("no-store");

    // No horizontal overflow on login screen
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    await page.screenshot({
      path: `test-results/phase1-login-${test.info().project.name}.png`,
      fullPage: true,
    });

    // Accessibility check on /login
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations).toEqual([]);
  });

  test("shows generic error on wrong password", async ({ page }) => {
    await loginAs(page, `wrong-${test.info().project.name}-${Date.now()}@crm.local`, "WrongPassword1234!");
    await expect(page.locator("form").getByRole("alert")).toContainText(
      "Invalid email or password.",
    );
  });

  test("Super Admin can sign in, view /admin/users, and check responsive layout", async ({
    page,
  }) => {
    await loginAs(page, ADMIN_EMAIL, DEMO_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: /Welcome back/i })).toBeVisible();

    // No horizontal overflow on dashboard
    const dashOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(dashOverflow).toBe(false);
    await page.screenshot({
      path: `test-results/phase1-dashboard-${test.info().project.name}.png`,
      fullPage: true,
    });

    await page.goto("/admin/users");
    await expect(page.getByRole("heading", { name: "Users & Roles" })).toBeVisible();
    await expect(page.getByText(ADMIN_EMAIL).locator("visible=true").first()).toBeVisible();

    const usersOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(usersOverflow).toBe(false);
    await page.screenshot({
      path: `test-results/phase1-admin-users-${test.info().project.name}.png`,
      fullPage: true,
    });

    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations).toEqual([]);
  });

  test("non-admin roles cannot access /admin/users UI or API", async ({ browser }) => {
    for (const email of [MANAGER_EMAIL, EXEC_EMAIL, VIEWER_EMAIL]) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await loginAs(page, email, DEMO_PASSWORD);
      await expect(page).toHaveURL(/\/dashboard$/);

      await page.goto("/admin/users");
      await expect(page).toHaveURL(/\/forbidden$/);

      const apiRes = await page.request.get("/api/admin/users");
      expect(apiRes.status()).toBe(403);

      await context.close();
    }
  });
});
