import { z } from "zod";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  validatePasswordPolicy,
} from "@/lib/password-policy";

export const roleKeySchema = z.enum([
  "SUPER_ADMIN",
  "SALES_MANAGER",
  "SALES_EXECUTIVE",
  "VIEWER",
]);

export const createUserSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters.").max(120),
    email: z.string().trim().min(1, "Email is required.").max(255).email("Enter a valid email address."),
    roleKey: roleKeySchema,
    temporaryPassword: z
      .string()
      .min(PASSWORD_MIN_LENGTH, `Temporary password must be at least ${PASSWORD_MIN_LENGTH} characters.`)
      .max(PASSWORD_MAX_LENGTH),
  })
  .strict()
  .superRefine((data, ctx) => {
    const check = validatePasswordPolicy(data.temporaryPassword, {
      email: data.email,
      name: data.name,
    });
    if (!check.valid) {
      ctx.addIssue({
        code: "custom",
        path: ["temporaryPassword"],
        message: check.error ?? "Password does not meet security requirements.",
      });
    }
  });

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters.").max(120).optional(),
    roleKey: roleKeySchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    (d) => d.name !== undefined || d.roleKey !== undefined || d.isActive !== undefined,
    { message: "Provide at least one field to update." },
  );

export const resetUserPasswordSchema = z
  .object({
    temporaryPassword: z
      .string()
      .min(PASSWORD_MIN_LENGTH, `Temporary password must be at least ${PASSWORD_MIN_LENGTH} characters.`)
      .max(PASSWORD_MAX_LENGTH),
  })
  .strict()
  .superRefine((data, ctx) => {
    const check = validatePasswordPolicy(data.temporaryPassword);
    if (!check.valid) {
      ctx.addIssue({
        code: "custom",
        path: ["temporaryPassword"],
        message: check.error ?? "Password does not meet security requirements.",
      });
    }
  });
