import { z } from "zod";
import { rupeesToPaise } from "@/lib/format";

const optionalUuid = z
  .string()
  .uuid("Invalid identifier.")
  .optional()
  .or(z.literal(""))
  .transform((v) => (v && v.length > 0 ? v : undefined));

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined));

const rupeeStringSchema = z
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
  );

export const stageKeySchema = z.enum(["NEW", "QUALIFIED", "PROPOSAL", "WON", "LOST"]);
export const activityTypeSchema = z.enum(["CALL", "MEETING", "NOTE"]);
export const taskPrioritySchema = z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]);
export const taskStatusSchema = z.enum(["TODO", "IN_PROGRESS", "DONE"]);

export const createDealSchema = z
  .object({
    title: z.string().trim().min(2, "Deal title is required.").max(180),
    valueRupees: rupeeStringSchema,
    stageKey: stageKeySchema.default("NEW"),
    expectedCloseDate: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined))
      .refine((v) => v === undefined || /^\d{4}-\d{2}-\d{2}$/.test(v), {
        message: "Enter a valid date.",
      }),
    lostReason: optionalTrimmed(1000),
    companyId: optionalUuid,
    contactId: optionalUuid,
    ownerId: optionalUuid,
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.stageKey === "LOST" && (!data.lostReason || data.lostReason.trim().length < 2)) {
      ctx.addIssue({
        code: "custom",
        path: ["lostReason"],
        message: "A reason is required when marking a deal as Lost.",
      });
    }
  });

export const updateDealSchema = z
  .object({
    title: z.string().trim().min(2, "Deal title is required.").max(180).optional(),
    valueRupees: rupeeStringSchema.optional(),
    expectedCloseDate: z
      .string()
      .trim()
      .nullable()
      .optional()
      .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), {
        message: "Enter a valid date.",
      }),
    companyId: z.string().uuid().nullable().optional().or(z.literal("")),
    contactId: z.string().uuid().nullable().optional().or(z.literal("")),
    ownerId: optionalUuid,
    lostReason: z.string().trim().max(1000).nullable().optional(),
  })
  .strict();

export const moveDealStageSchema = z
  .object({
    stageKey: stageKeySchema,
    lostReason: z.string().trim().max(1000).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.stageKey === "LOST" && (!data.lostReason || data.lostReason.trim().length < 2)) {
      ctx.addIssue({
        code: "custom",
        path: ["lostReason"],
        message: "A reason is required when moving a deal to Lost.",
      });
    }
  });

export const createActivitySchema = z
  .object({
    type: activityTypeSchema,
    subject: z.string().trim().min(2, "Subject is required.").max(180),
    body: optionalTrimmed(4000),
    occurredAt: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    followUpAt: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    followUpTitle: optionalTrimmed(180),
    followUpPriority: taskPrioritySchema.default("MEDIUM"),
    leadId: optionalUuid,
    companyId: optionalUuid,
    contactId: optionalUuid,
    dealId: optionalUuid,
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.leadId && !data.companyId && !data.contactId && !data.dealId) {
      ctx.addIssue({
        code: "custom",
        path: ["_form"],
        message: "Link the activity to at least one lead, company, contact, or deal.",
      });
    }
  });

export const createTaskSchema = z
  .object({
    title: z.string().trim().min(2, "Task title is required.").max(180),
    description: optionalTrimmed(2000),
    dueAt: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    priority: taskPrioritySchema.default("MEDIUM"),
    status: taskStatusSchema.default("TODO"),
    assigneeId: optionalUuid,
    leadId: optionalUuid,
    companyId: optionalUuid,
    contactId: optionalUuid,
    dealId: optionalUuid,
  })
  .strict();

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(2, "Task title is required.").max(180).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    dueAt: z.string().trim().nullable().optional(),
    priority: taskPrioritySchema.optional(),
    status: taskStatusSchema.optional(),
    assigneeId: optionalUuid,
  })
  .strict();

export const markNotificationReadSchema = z
  .object({
    id: z.string().uuid().optional(),
    markAll: z.boolean().optional(),
  })
  .strict()
  .refine((d) => Boolean(d.id) || d.markAll === true, {
    message: "Provide a notification id or markAll: true.",
  });
