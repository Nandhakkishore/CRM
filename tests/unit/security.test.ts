import { describe, expect, it } from "vitest";
import { validatePasswordPolicy } from "@/lib/password-policy";
import { hashPassword, verifyPassword } from "@/lib/security/password";
import {
  computeFullName,
  extractBusinessDomain,
  normalizeEmail,
  normalizePhone,
} from "@/lib/normalize";
import { redactSensitive } from "@/lib/logger";

describe("Security helpers", () => {
  it("enforces 12-128 char password policy and rejects weak patterns", () => {
    expect(validatePasswordPolicy("short12").valid).toBe(false);
    expect(validatePasswordPolicy("password1234").valid).toBe(false);
    expect(validatePasswordPolicy("aaaaaaaaaaaa").valid).toBe(false);
    expect(
      validatePasswordPolicy("priya-super-secret", { email: "priya@company.in" }).valid,
    ).toBe(false);
    expect(validatePasswordPolicy("A!k9-Quiet-River-42").valid).toBe(true);
  });

  it("normalizes email, Indian phones, names, and business domains", () => {
    expect(normalizeEmail("  User@Acme.IN ")).toBe("user@acme.in");
    expect(normalizePhone("+91 98765-43210")).toBe("9876543210");
    expect(normalizePhone("09876543210")).toBe("9876543210");
    expect(computeFullName("Priya", "Menon")).toBe("Priya Menon");
    expect(extractBusinessDomain("ravi@acme.co.in")).toBe("acme.co.in");
    expect(extractBusinessDomain("ravi@gmail.com")).toBeNull();
    expect(extractBusinessDomain("https://www.globex.in/about")).toBe("globex.in");
  });

  it("redacts passwords, tokens, cookies, and authorization headers", () => {
    const out = redactSensitive({
      email: "a@b.com",
      password: "secret",
      nested: { sessionId: "xyz", authorization: "Bearer abc" },
    }) as Record<string, unknown>;
    expect(out.password).toBe("[REDACTED]");
    expect((out.nested as Record<string, unknown>).sessionId).toBe("[REDACTED]");
    expect((out.nested as Record<string, unknown>).authorization).toBe("[REDACTED]");
    expect(out.email).toBe("a@b.com");
  });

  it("hashes and verifies passwords with Argon2id", async () => {
    const pw = "A!k9-Quiet-River-42";
    const hashed = await hashPassword(pw);
    expect(hashed.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(hashed, pw)).toBe(true);
    expect(await verifyPassword(hashed, "wrong-password-123")).toBe(false);
  });
});
