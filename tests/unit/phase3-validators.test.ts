import { describe, expect, it } from "vitest";
import {
  createActivitySchema,
  createDealSchema,
  moveDealStageSchema,
  updateTaskSchema,
} from "@/lib/validators/phase3";

describe("Phase 3 Zod validators", () => {
  it("requires a lostReason when creating or moving a deal to LOST", () => {
    expect(
      createDealSchema.safeParse({
        title: "Lost Deal",
        valueRupees: "100000",
        stageKey: "LOST",
      }).success,
    ).toBe(false);

    expect(
      moveDealStageSchema.safeParse({
        stageKey: "LOST",
      }).success,
    ).toBe(false);

    expect(
      moveDealStageSchema.safeParse({
        stageKey: "LOST",
        lostReason: "Went with incumbent vendor",
      }).success,
    ).toBe(true);
  });

  it("requires at least one linked entity on activities", () => {
    expect(
      createActivitySchema.safeParse({
        type: "CALL",
        subject: "Intro call",
      }).success,
    ).toBe(false);

    expect(
      createActivitySchema.safeParse({
        type: "CALL",
        subject: "Intro call",
        dealId: "11111111-1111-4111-8111-111111111111",
      }).success,
    ).toBe(true);
  });

  it("rejects unknown fields on task updates", () => {
    expect(
      updateTaskSchema.safeParse({
        status: "DONE",
        createdById: "11111111-1111-4111-8111-111111111111",
      }).success,
    ).toBe(false);
  });
});
