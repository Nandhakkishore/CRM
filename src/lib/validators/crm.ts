import { z } from "zod";
import { rupeesToPaise } from "@/lib/format";

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined));

const optionalEmail = z
  .string()
  .trim()
  .max(255)
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined))
  .refine((v) => v === undefined || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
    message: "Enter a valid email address.",
  });

const optionalPhone = z
  .string()
  .trim()
  .max(40)
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined))
  .refine((v) => v === undefined || v.replace(/\D/g, "").length >= 7, {
    message: "Enter a valid phone number (at least 7 digits).",
  });

const optionalUrl = z
  .string()
  .trim()
  .max(255)
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined))
  .refine(
    (v) => {
      if (v === undefined) return true;
      try {
        const parsed = new URL(v.startsWith("http://") || v.startsWith("https://") ? v : `https://${v}`);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "Enter a valid website URL." },
  );

const optionalUuid = z
  .string()
  .uuid("Invalid identifier.")
  .optional()
  .or(z.literal(""))
  .transform((v) => (v && v.length > 0 ? v : undefined));

export const leadStatusSchema = z.enum([
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "UNQUALIFIED",
  "CONVERTED",
]);

export const leadSourceSchema = z.enum([
  "WEBSITE",
  "REFERRAL",
  "COLD_CALL",
  "SOCIAL_MEDIA",
  "EMAIL_CAMPAIGN",
  "EVENT",
  "PARTNER",
  "OTHER",
]);

export const createLeadSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required.").max(100),
    lastName: optionalTrimmed(100),
    companyName: optionalTrimmed(180),
    email: optionalEmail,
    phone: optionalPhone,
    source: leadSourceSchema.default("OTHER"),
    status: z.enum(["NEW", "CONTACTED", "QUALIFIED", "UNQUALIFIED"]).default("NEW"),
    notes: optionalTrimmed(4000),
    ownerId: optionalUuid,
  })
  .strict();

export const updateLeadSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required.").max(100).optional(),
    lastName: z.string().trim().max(100).nullable().optional(),
    companyName: z.string().trim().max(180).nullable().optional(),
    email: z
      .string()
      .trim()
      .max(255)
      .nullable()
      .optional()
      .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
        message: "Enter a valid email address.",
      }),
    phone: z
      .string()
      .trim()
      .max(40)
      .nullable()
      .optional()
      .refine((v) => !v || v.replace(/\D/g, "").length >= 7, {
        message: "Enter a valid phone number (at least 7 digits).",
      }),
    source: leadSourceSchema.optional(),
    status: z.enum(["NEW", "CONTACTED", "QUALIFIED", "UNQUALIFIED"]).optional(),
    notes: z.string().trim().max(4000).nullable().optional(),
    ownerId: optionalUuid,
  })
  .strict();

export const duplicateCheckSchema = z
  .object({
    email: z.string().trim().max(255).optional(),
    phone: z.string().trim().max(40).optional(),
    excludeLeadId: optionalUuid,
    excludeContactId: optionalUuid,
  })
  .strict();

export const convertLeadSchema = z
  .object({
    dealTitle: z.string().trim().min(2, "Deal title is required.").max(180),
    dealValueRupees: z
      .string()
      .trim()
      .min(1, "Deal value is required.")
      .refine(
        (v) => {
          try {
            const p = rupeesToPaise(v);
            return p >= 0n && p <= 99_999_999_999_99n;
          } catch {
            return false;
          }
        },
        { message: "Enter a valid non-negative INR amount (up to 2 decimal places)." },
      ),
    expectedCloseDate: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined))
      .refine((v) => v === undefined || /^\d{4}-\d{2}-\d{2}$/.test(v), {
        message: "Enter a valid date.",
      }),
    companyName: optionalTrimmed(180),
  })
  .strict();

export const createCompanySchema = z
  .object({
    name: z.string().trim().min(1, "Company name is required.").max(180),
    domain: optionalTrimmed(255),
    industry: optionalTrimmed(100),
    website: optionalUrl,
    phone: optionalPhone,
    address: optionalTrimmed(500),
    city: optionalTrimmed(100),
    state: optionalTrimmed(100),
    postalCode: optionalTrimmed(20),
    ownerId: optionalUuid,
  })
  .strict();

export const updateCompanySchema = z
  .object({
    name: z.string().trim().min(1, "Company name is required.").max(180).optional(),
    domain: z.string().trim().max(255).nullable().optional(),
    industry: z.string().trim().max(100).nullable().optional(),
    website: z
      .string()
      .trim()
      .max(255)
      .nullable()
      .optional()
      .refine(
        (v) => {
          if (!v) return true;
          try {
            const parsed = new URL(v.startsWith("http://") || v.startsWith("https://") ? v : `https://${v}`);
            return parsed.protocol === "http:" || parsed.protocol === "https:";
          } catch {
            return false;
          }
        },
        { message: "Enter a valid website URL." },
      ),
    phone: z
      .string()
      .trim()
      .max(40)
      .nullable()
      .optional()
      .refine((v) => !v || v.replace(/\D/g, "").length >= 7, {
        message: "Enter a valid phone number (at least 7 digits).",
      }),
    address: z.string().trim().max(500).nullable().optional(),
    city: z.string().trim().max(100).nullable().optional(),
    state: z.string().trim().max(100).nullable().optional(),
    postalCode: z.string().trim().max(20).nullable().optional(),
    ownerId: optionalUuid,
  })
  .strict();

export const createContactSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required.").max(100),
    lastName: optionalTrimmed(100),
    email: optionalEmail,
    phone: optionalPhone,
    jobTitle: optionalTrimmed(120),
    companyId: optionalUuid,
    ownerId: optionalUuid,
  })
  .strict();

export const updateContactSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required.").max(100).optional(),
    lastName: z.string().trim().max(100).nullable().optional(),
    email: z
      .string()
      .trim()
      .max(255)
      .nullable()
      .optional()
      .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
        message: "Enter a valid email address.",
      }),
    phone: z
      .string()
      .trim()
      .max(40)
      .nullable()
      .optional()
      .refine((v) => !v || v.replace(/\D/g, "").length >= 7, {
        message: "Enter a valid phone number (at least 7 digits).",
      }),
    jobTitle: z.string().trim().max(120).nullable().optional(),
    companyId: z.string().uuid("Invalid company.").nullable().optional().or(z.literal("")),
    ownerId: optionalUuid,
  })
  .strict();
