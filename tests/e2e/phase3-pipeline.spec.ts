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
const SAME_ORIGIN = { Origin: BASE_ORIGIN };

async function loginAs(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test.describe("Phase 3 Pipeline, Activities, Tasks & Notifications", () => {
  test("Sales Exec creates deal, logs call with follow-up, moves stages via non-drag menu, and checks Lost reason", async ({
    browser,
  }) => {
    const projectName = test.info().project.name;
    const tag = `${projectName}-${Date.now()}`;
    const dealTitle = `Cloud Deal ${tag}`;
    const lostDealTitle = `Lost Deal ${tag}`;

    // Lookup Exec 2 ID via admin or direct creation check
    const ctx2 = await browser.newContext();
    const page2 = await ctx2.newPage();
    await loginAs(page2, EXEC2_EMAIL, DEMO_PASSWORD);
    const exec2Profile = await page2.request.get("/api/profile");
    const exec2Id = ((await exec2Profile.json()).user as { id: string }).id;
    await ctx2.close();

    const ctx1 = await browser.newContext();
    const page = await ctx1.newPage();
    await loginAs(page, EXEC1_EMAIL, DEMO_PASSWORD);

    // Create deal via API for fast setup
    const createRes = await page.request.post("/api/deals", {
      headers: SAME_ORIGIN,
      data: { title: dealTitle, valueRupees: "325000", stageKey: "NEW" },
    });
    expect(createRes.status()).toBe(201);
    const dealId = ((await createRes.json()).deal as { id: string }).id;

    // Create second deal for Lost reason test
    const lostCreateRes = await page.request.post("/api/deals", {
      headers: SAME_ORIGIN,
      data: { title: lostDealTitle, valueRupees: "75000", stageKey: "NEW" },
    });
    expect(lostCreateRes.status()).toBe(201);
    const lostDealId = ((await lostCreateRes.json()).deal as { id: string }).id;

    // API guard: LOST without reason must fail with 400
    const badLost = await page.request.patch(`/api/deals/${lostDealId}/stage`, {
      headers: SAME_ORIGIN,
      data: { stageKey: "LOST" },
    });
    expect(badLost.status()).toBe(400);

    // API guard: LOST with reason succeeds
    const goodLost = await page.request.patch(`/api/deals/${lostDealId}/stage`, {
      headers: SAME_ORIGIN,
      data: { stageKey: "LOST", lostReason: "Budget postponed" },
    });
    expect(goodLost.status()).toBe(200);

    // API guard: Sales Exec cannot assign a task to another user
    const taskResp = await page.request.post("/api/tasks", {
      headers: SAME_ORIGIN,
      data: { title: "Cross-assign check", assigneeId: exec2Id },
    });
    // Server ignores other assigneeId for Sales Exec on create -> forces self
    expect(taskResp.status()).toBe(201);
    const createdTask = (await taskResp.json()).task as { id: string; assigneeId: string };
    expect(createdTask.assigneeId).not.toBe(exec2Id);

    // Attempting to REASSIGN existing task to Exec 2 must return 400
    const badReassign = await page.request.patch(`/api/tasks/${createdTask.id}`, {
      headers: SAME_ORIGIN,
      data: { assigneeId: exec2Id },
    });
    expect(badReassign.status()).toBe(400);

    // Open Deal Detail UI and log a Call with follow-up date
    await page.goto(`/deals/${dealId}`);
    await expect(page.getByRole("heading", { name: dealTitle })).toBeVisible();
    await page.getByRole("button", { name: "Log Activity" }).click();
    await page.getByLabel(/Subject/i).fill(`Discovery Call ${tag}`);
    await page.getByLabel(/Follow-up date/i).fill("2026-12-23T18:00");
    await page.getByRole("button", { name: "Save activity" }).click();

    await expect(page.getByText(`Discovery Call ${tag}`, { exact: true })).toBeVisible();
    await expect(page.getByText(`Follow up: Discovery Call ${tag}`, { exact: true })).toBeVisible();

    // Move deal via accessible non-drag stage buttons: Qualified -> Proposal -> Won
    await page.getByRole("button", { name: "Qualified", exact: true }).click();
    await expect(page.getByRole("button", { name: "Qualified", exact: true })).toBeDisabled();
    await page.getByRole("button", { name: "Proposal", exact: true }).click();
    await expect(page.getByRole("button", { name: "Proposal", exact: true })).toBeDisabled();
    await page.getByRole("button", { name: "Won", exact: true }).click();
    await expect(page.getByRole("button", { name: "Won", exact: true })).toBeDisabled();
    // Wait for toast confirming server persisted Won stage before navigating
    await expect(page.getByText("Stage updated to Won.")).toBeVisible();

    // Check /pipeline screenshot + axe + zero horizontal overflow
    await page.goto(`/pipeline?q=${encodeURIComponent(tag)}`);
    await expect(page.getByRole("link", { name: dealTitle })).toBeVisible();
    const pipeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(pipeOverflow).toBe(false);
    await page.screenshot({
      path: `test-results/phase3-pipeline-${projectName}.png`,
      fullPage: true,
    });
    const axePipe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axePipe.violations).toEqual([]);

    // Verify auto-created follow-up task appears on /tasks?bucket=today + screenshot + axe
    await page.goto("/tasks?bucket=today");
    await expect(page.getByText(`Follow up: Discovery Call ${tag}`).first()).toBeVisible();
    const tasksOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(tasksOverflow).toBe(false);
    await page.screenshot({
      path: `test-results/phase3-tasks-${projectName}.png`,
      fullPage: true,
    });
    const axeTasks = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeTasks.violations).toEqual([]);

    await ctx1.close();
  });

  test("Viewer is denied write access on Deals, Activities, and Tasks APIs", async ({ page }) => {
    await loginAs(page, VIEWER_EMAIL, DEMO_PASSWORD);
    expect((await page.request.get("/api/pipeline")).status()).toBe(200);
    expect(
      (
        await page.request.post("/api/deals", {
          headers: SAME_ORIGIN,
          data: { title: "Blocked Deal", valueRupees: "1000" },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await page.request.post("/api/activities", {
          headers: SAME_ORIGIN,
          data: {
            type: "NOTE",
            subject: "Blocked note",
            dealId: "11111111-1111-4111-8111-111111111111",
          },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await page.request.post("/api/tasks", {
          headers: SAME_ORIGIN,
          data: { title: "Blocked task" },
        })
      ).status(),
    ).toBe(403);
  });
});
