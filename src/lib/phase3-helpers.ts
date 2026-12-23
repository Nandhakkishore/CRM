import { prisma } from "@/lib/db";
import {
  companyScopeWhere,
  contactScopeWhere,
  dealScopeWhere,
  leadScopeWhere,
  type SessionUser,
} from "@/lib/authz";
import { BadRequestError } from "@/lib/errors";
import { canAssignOthers } from "@/lib/permissions";
import { parseISTDateTimeInput } from "@/lib/format";

/** Parses either an ISO datetime string or an IST datetime-local string to UTC Date. */
export function parseDateTimeFlexible(input?: string | null): Date | null {
  if (!input || input.trim().length === 0) return null;
  const trimmed = input.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return parseISTDateTimeInput(trimmed);
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Verifies that all provided linked entity IDs exist and are accessible to `actor`. */
export async function assertAccessibleLinkedEntities(
  actor: SessionUser,
  links: {
    leadId?: string | null;
    companyId?: string | null;
    contactId?: string | null;
    dealId?: string | null;
  },
  tx: Pick<typeof prisma, "lead" | "company" | "contact" | "deal"> = prisma,
): Promise<{
  leadId: string | null;
  companyId: string | null;
  contactId: string | null;
  dealId: string | null;
}> {
  if (links.leadId) {
    const lead = await tx.lead.findFirst({
      where: { id: links.leadId, ...leadScopeWhere(actor) },
      select: { id: true },
    });
    if (!lead) throw new BadRequestError("Linked lead is invalid or inaccessible.");
  }
  if (links.companyId) {
    const company = await tx.company.findFirst({
      where: { id: links.companyId, ...companyScopeWhere(actor) },
      select: { id: true },
    });
    if (!company) throw new BadRequestError("Linked company is invalid or inaccessible.");
  }
  if (links.contactId) {
    const contact = await tx.contact.findFirst({
      where: { id: links.contactId, ...contactScopeWhere(actor) },
      select: { id: true },
    });
    if (!contact) throw new BadRequestError("Linked contact is invalid or inaccessible.");
  }
  if (links.dealId) {
    const deal = await tx.deal.findFirst({
      where: { id: links.dealId, ...dealScopeWhere(actor) },
      select: { id: true },
    });
    if (!deal) throw new BadRequestError("Linked deal is invalid or inaccessible.");
  }

  return {
    leadId: links.leadId ?? null,
    companyId: links.companyId ?? null,
    contactId: links.contactId ?? null,
    dealId: links.dealId ?? null,
  };
}

export async function resolveTaskAssigneeForCreate(
  actor: SessionUser,
  requestedAssigneeId?: string,
  tx: Pick<typeof prisma, "user"> = prisma,
): Promise<string> {
  if (!requestedAssigneeId || !canAssignOthers(actor.role, "tasks")) {
    return actor.id;
  }
  const target = await tx.user.findFirst({
    where: { id: requestedAssigneeId, isActive: true, deletedAt: null },
    select: { id: true },
  });
  if (!target) {
    throw new BadRequestError("Selected assignee is invalid or inactive.", {
      assigneeId: ["Selected assignee is invalid or inactive."],
    });
  }
  return target.id;
}

export async function resolveTaskAssigneeForUpdate(
  actor: SessionUser,
  currentAssigneeId: string,
  requestedAssigneeId?: string,
  tx: Pick<typeof prisma, "user"> = prisma,
): Promise<{ assigneeId: string; reassigned: boolean }> {
  if (!requestedAssigneeId || requestedAssigneeId === currentAssigneeId) {
    return { assigneeId: currentAssigneeId, reassigned: false };
  }
  if (!canAssignOthers(actor.role, "tasks")) {
    throw new BadRequestError("You can only assign tasks to yourself.", {
      assigneeId: ["You can only assign tasks to yourself."],
    });
  }
  const target = await tx.user.findFirst({
    where: { id: requestedAssigneeId, isActive: true, deletedAt: null },
    select: { id: true },
  });
  if (!target) {
    throw new BadRequestError("Selected assignee is invalid or inactive.", {
      assigneeId: ["Selected assignee is invalid or inactive."],
    });
  }
  return { assigneeId: target.id, reassigned: target.id !== currentAssigneeId };
}
