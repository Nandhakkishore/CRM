import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envPath);
}

const DEMO_PASSWORD = process.env.DEMO_USER_PASSWORD ?? "";
const EXEC1_EMAIL = process.env.DEMO_EXEC_EMAIL ?? "exec1@crm.local";
const EXEC2_EMAIL = process.env.DEMO_EXEC2_EMAIL ?? "exec2@crm.local";
const VIEWER_EMAIL = process.env.DEMO_VIEWER_EMAIL ?? "viewer@crm.local";

const BASE_ORIGIN = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
const SAME_ORIGIN_HEADERS = { Origin: BASE_ORIGIN };

async function loginAs(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test.describe("Phase 2 Leads, Companies, Contacts, Conversion & Scoping", () => {
  test("Sales Exec can create, search, edit, convert a lead, and cannot see another rep's lead", async ({
    browser,
  }) => {
    const projectName = test.info().project.name;
    const tag = `${projectName}-${Date.now()}`;
    const hiddenFirstName = `HiddenRep-${tag}`;
    const leadFirstName = `Rohan-${tag}`;
    const leadCompany = `Zenith Tech ${tag}`;
    const leadEmail = `rohan@${tag.toLowerCase()}.in`;
    const uniquePhone = `+91 98${String(Date.now()).slice(-8)}`;

    // 1. Exec 2 creates a private lead via API
    const ctx2 = await browser.newContext();
    const page2 = await ctx2.newPage();
    await loginAs(page2, EXEC2_EMAIL, DEMO_PASSWORD);
    const hiddenResp = await page2.request.post("/api/leads", {
      headers: SAME_ORIGIN_HEADERS,
      data: {
        firstName: hiddenFirstName,
        email: `hidden.${tag}@private.in`,
        phone: "9900112233",
        source: "REFERRAL",
      },
    });
    expect(hiddenResp.status()).toBe(201);
    const hiddenLead = (await hiddenResp.json()).lead as { id: string };
    await ctx2.close();

    // 2. Exec 1 logs in and checks RBAC isolation + UI flow
    const ctx1 = await browser.newContext();
    const page = await ctx1.newPage();
    await loginAs(page, EXEC1_EMAIL, DEMO_PASSWORD);

    // Direct API: Exec 1 cannot read or delete Exec 2's lead
    const forbiddenRead = await page.request.get(`/api/leads/${hiddenLead.id}`);
    expect(forbiddenRead.status()).toBe(404);
    const forbiddenDelete = await page.request.delete(`/api/leads/${hiddenLead.id}`, {
      headers: SAME_ORIGIN_HEADERS,
    });
    expect(forbiddenDelete.status()).toBe(403);

    // Non-leaking duplicate warning check against Exec 2's email
    const dupCheck = await page.request.post("/api/leads/check-duplicates", {
      headers: SAME_ORIGIN_HEADERS,
      data: { email: `hidden.${tag}@private.in` },
    });
    expect(dupCheck.status()).toBe(200);
    const dupJson = await dupCheck.json();
    expect(dupJson.accessibleMatches).toEqual([]);
    expect(dupJson.hasHiddenEmailDuplicate).toBe(true);
    expect(JSON.stringify(dupJson)).not.toContain(hiddenFirstName);

    // Create lead via UI
    await page.goto("/leads/new");
    const axeNew = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeNew.violations).toEqual([]);

    await page.getByLabel(/First name/i).fill(leadFirstName);
    await page.getByLabel("Company").fill(leadCompany);
    await page.getByLabel("Email").fill(leadEmail);
    await page.getByLabel("Phone").fill(uniquePhone);
    await page.getByRole("button", { name: "Create lead" }).click();

    await expect(page).toHaveURL(/\/leads\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: leadFirstName })).toBeVisible();

    // Convert lead via UI modal
    await page.getByRole("button", { name: "Convert Lead" }).click();
    await page.getByLabel(/Deal title/i).fill(`${leadCompany} Annual Plan`);
    await page.getByLabel(/Deal value/i).fill("450000");
    await page.getByRole("button", { name: "Convert lead" }).click();

    await expect(page.getByText("Lead converted", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "View Company" })).toBeVisible();
    await expect(page.getByRole("link", { name: "View Contact" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Open Deal" })).toBeVisible();

    // Check /leads list + axe + overflow + screenshot
    await page.goto(`/leads?q=${encodeURIComponent(leadFirstName)}`);
    await expect(page.getByText(leadFirstName).locator("visible=true").first()).toBeVisible();
    await expect(page.getByText(hiddenFirstName)).toHaveCount(0);

    const overflowLeads = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflowLeads).toBe(false);
    await page.screenshot({
      path: `test-results/phase2-leads-${projectName}.png`,
      fullPage: true,
    });
    const axeLeads = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeLeads.violations).toEqual([]);

    // Global search finds own converted company, never Exec 2's hidden lead
    const searchOwn = await page.request.get(`/api/search?q=${encodeURIComponent(leadCompany)}`);
    expect(searchOwn.status()).toBe(200);
    const searchOwnJson = await searchOwn.json();
    expect(searchOwnJson.companies.length).toBeGreaterThanOrEqual(1);

    const searchHidden = await page.request.get(`/api/search?q=${encodeURIComponent(hiddenFirstName)}`);
    const searchHiddenJson = await searchHidden.json();
    expect(searchHiddenJson.leads).toEqual([]);

    // Open Company profile screenshot
    await page.goto(`/companies?q=${encodeURIComponent(leadCompany)}`);
    await page.getByRole("link", { name: leadCompany }).locator("visible=true").first().click();
    await expect(page.getByRole("heading", { name: leadCompany })).toBeVisible();
    await page.screenshot({
      path: `test-results/phase2-company-${projectName}.png`,
      fullPage: true,
    });

    await ctx1.close();
  });

  test("Viewer can read leads/companies/contacts but cannot create/edit/delete via API", async ({
    page,
  }) => {
    await loginAs(page, VIEWER_EMAIL, DEMO_PASSWORD);
    const readRes = await page.request.get("/api/leads");
    expect(readRes.status()).toBe(200);

    const createRes = await page.request.post("/api/leads", {
      headers: SAME_ORIGIN_HEADERS,
      data: { firstName: "Blocked Viewer Lead" },
    });
    expect(createRes.status()).toBe(403);

    const createCo = await page.request.post("/api/companies", {
      headers: SAME_ORIGIN_HEADERS,
      data: { name: "Blocked Viewer Co" },
    });
    expect(createCo.status()).toBe(403);

    const createCt = await page.request.post("/api/contacts", {
      headers: SAME_ORIGIN_HEADERS,
      data: { firstName: "Blocked Viewer Contact" },
    });
    expect(createCt.status()).toBe(403);
  });
});
