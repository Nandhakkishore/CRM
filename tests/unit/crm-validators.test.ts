import { describe, expect, it } from "vitest";
import {
  convertLeadSchema,
  createCompanySchema,
  createContactSchema,
  createLeadSchema,
  updateLeadSchema,
} from "@/lib/validators/crm";

describe("Phase 2 CRM Zod validators", () => {
  it("rejects unknown fields to prevent mass assignment", () => {
    expect(
      createLeadSchema.safeParse({
        firstName: "Asha",
        createdById: "11111111-1111-4111-8111-111111111111",
      }).success,
    ).toBe(false);

    expect(
      updateLeadSchema.safeParse({
        status: "CONVERTED",
      }).success,
    ).toBe(false);

    expect(
      createCompanySchema.safeParse({
        name: "Acme",
        deletedAt: new Date().toISOString(),
      }).success,
    ).toBe(false);

    expect(
      createContactSchema.safeParse({
        firstName: "Raj",
        role: "SUPER_ADMIN",
      }).success,
    ).toBe(false);
  });

  it("validates email, phone, website, and INR deal value cleanly", () => {
    expect(
      createLeadSchema.safeParse({
        firstName: "Asha",
        email: "not-an-email",
      }).success,
    ).toBe(false);

    expect(
      createLeadSchema.safeParse({
        firstName: "Asha",
        phone: "123",
      }).success,
    ).toBe(false);

    expect(
      createCompanySchema.safeParse({
        name: "Acme",
        website: "javascript:alert(1)",
      }).success,
    ).toBe(false);

    expect(
      convertLeadSchema.safeParse({
        dealTitle: "Enterprise Deal",
        dealValueRupees: "-500",
      }).success,
    ).toBe(false);

    expect(
      convertLeadSchema.safeParse({
        dealTitle: "Enterprise Deal",
        dealValueRupees: "2,50,000.50",
        expectedCloseDate: "2027-01-31",
      }).success,
    ).toBe(true);
  });
});
