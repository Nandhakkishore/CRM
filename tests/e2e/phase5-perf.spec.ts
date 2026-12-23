import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envPath);
}

const DEMO_PASSWORD = process.env.DEMO_USER_PASSWORD ?? "";
const ADMIN_EMAIL = process.env.DEMO_ADMIN_EMAIL ?? "admin@crm.local";

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx]!;
}

async function measureLcp(page: import("@playwright/test").Page, url: string): Promise<number> {
  await page.addInitScript(() => {
    (window as unknown as { __lcp: number }).__lcp = 0;
    try {
      const obs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          (window as unknown as { __lcp: number }).__lcp = entry.startTime;
        }
      });
      obs.observe({ type: "largest-contentful-paint", buffered: true });
    } catch {
      // ignore if unsupported
    }
  });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForTimeout(200);
  return page.evaluate(() => Math.round((window as unknown as { __lcp: number }).__lcp));
}

test.describe("Phase 5 Performance Targets (10k leads / 2k deals / 50k activities)", () => {
  test("measures page LCP (< 2500ms) and API p95 (< 500ms) on production build", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Work email").fill(ADMIN_EMAIL);
    await page.getByLabel("Password").fill(DEMO_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    // Warm up sample deal ID for timeline benchmark
    const dealList = await (await page.request.get("/api/deals?page=1")).json();
    const sampleDealId = (dealList.items[0] as { id: string } | undefined)?.id;
    expect(sampleDealId).toBeTruthy();

    // 1. Page LCP measurements
    const lcpPages = [
      "/dashboard",
      "/leads",
      "/pipeline",
      "/reports",
      `/deals/${sampleDealId}`,
    ];
    const lcpResults: Record<string, number> = {};
    for (const p of lcpPages) {
      const lcp = await measureLcp(page, p);
      lcpResults[p] = lcp;
      console.log(`LCP ${p}: ${lcp} ms`);
      expect(lcp).toBeLessThan(2500);
    }

    // 2. API p95 latency measurements (20 calls per endpoint after 2 warm-up calls)
    const endpoints = [
      "/api/dashboard",
      "/api/leads?page=1",
      "/api/leads?q=Sharma&page=1",
      "/api/pipeline",
      "/api/reports",
      "/api/search?q=Apex",
      `/api/activities?dealId=${sampleDealId}&page=1`,
      "/api/tasks?bucket=pending&page=1",
      "/api/admin/audit-logs?page=1",
    ];

    const apiSummary: Array<{ endpoint: string; p50: number; p95: number; max: number }> = [];
    for (const ep of endpoints) {
      // Warm up
      await page.request.get(ep);
      await page.request.get(ep);

      const durations: number[] = [];
      for (let i = 0; i < 20; i++) {
        const t0 = performance.now();
        const res = await page.request.get(ep);
        expect(res.status()).toBe(200);
        durations.push(Math.round(performance.now() - t0));
      }
      const p50 = percentile(durations, 50);
      const p95 = percentile(durations, 95);
      const max = Math.max(...durations);
      apiSummary.push({ endpoint: ep, p50, p95, max });
      console.log(`API ${ep}: p50=${p50}ms p95=${p95}ms max=${max}ms`);
      expect(p95).toBeLessThan(500);
    }

    console.log("PERF_REPORT_JSON=" + JSON.stringify({ lcpResults, apiSummary }));
  });
});
