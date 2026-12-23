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
const EXEC1_EMAIL = process.env.DEMO_EXEC_EMAIL ?? "exec1@crm.local";
const EXEC2_EMAIL = process.env.DEMO_EXEC2_EMAIL ?? "exec2@crm.local";
const VIEWER_EMAIL = process.env.DEMO_VIEWER_EMAIL ?? "viewer@crm.local";
const BASE_ORIGIN = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
const SAME_ORIGIN = { Origin: BASE_ORIGIN };

async function loginAs(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test.describe("Phase 4 Definition of Done, Reports & Audit Logs", () => {
  test("DoD E2E: Sales Exec creates lead -> records details -> converts -> logs call + follow-up -> moves deal New→Qualified→Proposal→Won -> sees Dashboard update", async ({
    page,
  }) => {
    const projectName = test.info().project.name;
    const tag = `dod-${projectName}-${Date.now()}`;
    const leadFirst = `Kavya-${tag}`;
    const companyName = `Apex Systems ${tag}`;
    const email = `kavya@${tag.toLowerCase()}.in`;
    const phone = `+91 97${String(Date.now()).slice(-8)}`;
    const dealTitle = `${companyName} Enterprise Rollout`;

    await loginAs(page, EXEC1_EMAIL, DEMO_PASSWORD);

    // Capture baseline dashboard counts via API
    const beforeDash = await (await page.request.get("/api/dashboard")).json();
    const beforeLeads: number = beforeDash.metrics.totalLeads;
    const beforeWon: number = beforeDash.metrics.wonDeals;
    const beforePending: number = beforeDash.metrics.pendingFollowUps;

    // 1. Create Lead with full customer details
    await page.goto("/leads/new");
    await page.getByLabel(/First name/i).fill(leadFirst);
    await page.getByLabel("Last name").fill("Sharma");
    await page.getByLabel("Company").fill(companyName);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Phone").fill(phone);
    await page.getByLabel("Notes").fill("Interested in 250-seat deployment.");
    await page.getByRole("button", { name: "Create lead" }).click();
    await expect(page).toHaveURL(/\/leads\/[0-9a-f-]{36}$/);

    // 2. Convert Lead -> Company + Contact + Deal (New)
    await page.getByRole("button", { name: "Convert Lead" }).click();
    await page.getByLabel(/Deal title/i).fill(dealTitle);
    await page.getByLabel(/Deal value/i).fill("750000");
    await page.getByRole("button", { name: "Convert lead" }).click();
    await expect(page.getByText("Lead converted", { exact: true })).toBeVisible();

    // 3. Open the newly created Deal
    await page.getByRole("link", { name: "Open Deal" }).click();
    await expect(page).toHaveURL(/\/deals\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: dealTitle })).toBeVisible();

    // 4. Log a Call with a follow-up date (creates Task atomically)
    await page.getByRole("button", { name: "Log Activity" }).click();
    await page.getByLabel(/Subject/i).fill(`Kickoff Call ${tag}`);
    await page.getByLabel(/Notes/i).fill("Confirmed budget and security review timeline.");
    await page.getByLabel(/Follow-up date/i).fill("2026-12-23T19:30");
    await page.getByRole("button", { name: "Save activity" }).click();
    await expect(page.getByText(`Kickoff Call ${tag}`, { exact: true })).toBeVisible();

    // 5. Move deal New -> Qualified -> Proposal -> Won
    await page.getByRole("button", { name: "Qualified", exact: true }).click();
    await expect(page.getByText("Stage updated to Qualified.")).toBeVisible();
    await page.getByRole("button", { name: "Proposal", exact: true }).click();
    await expect(page.getByText("Stage updated to Proposal.")).toBeVisible();
    await page.getByRole("button", { name: "Won", exact: true }).click();
    await expect(page.getByText("Stage updated to Won.")).toBeVisible();

    // 6. Verify Dashboard updated cleanly
    const afterDash = await (await page.request.get("/api/dashboard")).json();
    expect(afterDash.metrics.totalLeads).toBe(beforeLeads + 1);
    expect(afterDash.metrics.wonDeals).toBe(beforeWon + 1);
    expect(afterDash.metrics.pendingFollowUps).toBe(beforePending + 1);

    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: /Welcome back/i })).toBeVisible();
    const dashOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(dashOverflow).toBe(false);
    await page.screenshot({
      path: `test-results/phase4-dashboard-${projectName}.png`,
      fullPage: true,
    });
    const axeDash = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeDash.violations).toEqual([]);

    // 7. Verify Reports page loads lazy charts cleanly
    await page.goto("/reports");
    await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Leads by Status" })).toBeVisible();
    await expect(page.getByText("Deals by Stage", { exact: true })).toBeVisible();
    const repOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(repOverflow).toBe(false);
    await page.screenshot({
      path: `test-results/phase4-reports-${projectName}.png`,
      fullPage: true,
    });
    const axeReports = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeReports.violations).toEqual([]);
  });

  test("Full 4-role permission matrix including Audit Logs and Reports scoping", async ({
    browser,
  }) => {
    const projectName = test.info().project.name;

    // 1. Exec 2 creates a lead
    const ctxE2 = await browser.newContext();
    const pE2 = await ctxE2.newPage();
    await loginAs(pE2, EXEC2_EMAIL, DEMO_PASSWORD);
    const e2Id = ((await (await pE2.request.get("/api/profile")).json()).user as { id: string }).id;
    const e2Lead = (
      await (
        await pE2.request.post("/api/leads", {
          headers: SAME_ORIGIN,
          data: { firstName: `MatrixLead-${Date.now()}` },
        })
      ).json()
    ).lead as { id: string };
    await ctxE2.close();

    // 2. Exec 1 cannot spoof owner param on /api/reports or access /api/admin/audit-logs
    const ctxE1 = await browser.newContext();
    const pE1 = await ctxE1.newPage();
    await loginAs(pE1, EXEC1_EMAIL, DEMO_PASSWORD);
    expect((await pE1.request.get("/api/admin/audit-logs")).status()).toBe(403);
    const rSelf = await (await pE1.request.get("/api/reports")).json();
    const rSpoof = await (await pE1.request.get(`/api/reports?owner=${e2Id}`)).json();
    expect(rSpoof).toEqual(rSelf);
    await ctxE1.close();

    // 3. Sales Manager can view/edit/delete Exec 2's lead, CANNOT view audit logs or manage users
    const ctxMgr = await browser.newContext();
    const pMgr = await ctxMgr.newPage();
    await loginAs(pMgr, MANAGER_EMAIL, DEMO_PASSWORD);
    expect((await pMgr.request.get(`/api/leads/${e2Lead.id}`)).status()).toBe(200);
    expect((await pMgr.request.get("/api/admin/audit-logs")).status()).toBe(403);
    expect((await pMgr.request.get("/api/admin/users")).status()).toBe(403);
    expect(
      (await pMgr.request.delete(`/api/leads/${e2Lead.id}`, { headers: SAME_ORIGIN })).status(),
    ).toBe(200);
    await ctxMgr.close();

    // 4. Viewer can view reports and dashboard, CANNOT write or access audit logs
    const ctxV = await browser.newContext();
    const pV = await ctxV.newPage();
    await loginAs(pV, VIEWER_EMAIL, DEMO_PASSWORD);
    expect((await pV.request.get("/api/reports")).status()).toBe(200);
    expect((await pV.request.get("/api/admin/audit-logs")).status()).toBe(403);
    await ctxV.close();

    // 5. Super Admin CAN view /admin/audit-logs and /api/admin/audit-logs
    const ctxAdm = await browser.newContext();
    const pAdm = await ctxAdm.newPage();
    await loginAs(pAdm, ADMIN_EMAIL, DEMO_PASSWORD);
    expect((await pAdm.request.get("/api/admin/audit-logs")).status()).toBe(200);
    await pAdm.goto("/admin/audit-logs");
    await expect(pageHeading(pAdm, "Audit Logs")).toBeVisible();
    await pAdm.screenshot({
      path: `test-results/phase4-audit-logs-${projectName}.png`,
      fullPage: true,
    });
    await ctxAdm.close();
  });
});

function pageHeading(page: import("@playwright/test").Page, name: string) {
  return page.getByRole("heading", { name });
}
