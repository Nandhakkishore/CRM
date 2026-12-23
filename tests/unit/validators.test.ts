import { describe, expect, it } from "vitest";
import { changePasswordSchema, loginSchema } from "@/lib/validators/auth";
import { createUserSchema, updateUserSchema } from "@/lib/validators/admin";

describe("Strict Zod validators", () => {
  it("rejects unknown fields on login and user creation (mass-assignment guard)", () => {
    expect(
      loginSchema.safeParse({
        email: "admin@crm.local",
        password: "A!k9-Quiet-River-42",
        role: "SUPER_ADMIN",
      }).success,
    ).toBe(false);

    expect(
      createUserSchema.safeParse({
        name: "Test User",
        email: "test@crm.local",
        roleKey: "SALES_EXECUTIVE",
        temporaryPassword: "A!k9-Quiet-River-42",
        isActive: true,
      }).success,
    ).toBe(false);
  });

  it("enforces password confirmation and difference on password change", () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "A!k9-Quiet-River-42",
        newPassword: "A!k9-Quiet-River-42",
        confirmPassword: "A!k9-Quiet-River-42",
      }).success,
    ).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: "A!k9-Quiet-River-42",
        newPassword: "B@m7-Bright-Ocean-99",
        confirmPassword: "different-password",
      }).success,
    ).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: "A!k9-Quiet-River-42",
        newPassword: "B@m7-Bright-Ocean-99",
        confirmPassword: "B@m7-Bright-Ocean-99",
      }).success,
    ).toBe(true);
  });

  it("requires at least one valid field on updateUserSchema", () => {
    expect(updateUserSchema.safeParse({}).success).toBe(false);
    expect(updateUserSchema.safeParse({ isActive: false }).success).toBe(true);
    expect(updateUserSchema.safeParse({ roleKey: "VIEWER" }).success).toBe(true);
    expect(updateUserSchema.safeParse({ ownerId: "abc" }).success).toBe(false);
  });
});
