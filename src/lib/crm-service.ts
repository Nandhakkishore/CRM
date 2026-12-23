import type { NotificationType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { BadRequestError } from "@/lib/errors";
import { canAssignOthers, type Resource } from "@/lib/permissions";
import type { SessionUser } from "@/lib/authz";
import { companyScopeWhere, contactScopeWhere, leadScopeWhere } from "@/lib/authz";

/**
 * Resolves the authoritative ownerId for create/update mutations.
 * Never trusts client-supplied ownerId unless caller has `assign_all` AND target user is active.
 */
export async function resolveOwnerIdForCreate(
  actor: SessionUser,
  resource: "leads" | "companies" | "contacts" | "deals",
  requestedOwnerId?: string,
  tx: Pick<typeof prisma, "user"> = prisma,
): Promise<string> {
  const canAssign =
    resource === "leads" ? canAssignOthers(actor.role, "leads") : canAssignOthers(actor.role, "leads");

  if (!requestedOwnerId || !canAssign) {
    return actor.id;
  }

  const target = await tx.user.findFirst({
    where: { id: requestedOwnerId, isActive: true, deletedAt: null },
    select: { id: true },
  });
  if (!target) {
    throw new BadRequestError("Selected owner is invalid or inactive.", {
      ownerId: ["Selected owner is invalid or inactive."],
    });
  }
  return target.id;
}

export async function resolveOwnerIdForUpdate(
  actor: SessionUser,
  currentOwnerId: string,
  requestedOwnerId?: string,
  tx: Pick<typeof prisma, "user"> = prisma,
): Promise<{ ownerId: string; reassigned: boolean }> {
  if (!requestedOwnerId || requestedOwnerId === currentOwnerId) {
    return { ownerId: currentOwnerId, reassigned: false };
  }
  if (!canAssignOthers(actor.role, "leads")) {
    // Sales Executives can only assign to self (ignore/reject reassigning to others)
    throw new BadRequestError("You can only assign records to yourself.", {
      ownerId: ["You can only assign records to yourself."],
    });
  }
  const target = await tx.user.findFirst({
    where: { id: requestedOwnerId, isActive: true, deletedAt: null },
    select: { id: true },
  });
  if (!target) {
    throw new BadRequestError("Selected owner is invalid or inactive.", {
      ownerId: ["Selected owner is invalid or inactive."],
    });
  }
  return { ownerId: target.id, reassigned: target.id !== currentOwnerId };
}

export async function createNotification(
  input: {
    recipientId: string;
    type: NotificationType;
    title: string;
    body?: string;
    entityType?: string;
    entityId?: string;
  },
  tx: Pick<typeof prisma, "notification"> = prisma,
): Promise<void> {
  await tx.notification.create({
    data: {
      recipientId: input.recipientId,
      type: input.type,
      title: input.title.slice(0, 180),
      body: input.body ? input.body.slice(0, 500) : null,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
    },
  });
}

export interface DuplicateMatchSummary {
  id: string;
  entityType: "lead" | "contact";
  displayName: string;
  matchedOn: Array<"email" | "phone">;
}

export interface DuplicateCheckResult {
  accessibleMatches: DuplicateMatchSummary[];
  hasHiddenEmailDuplicate: boolean;
  hasHiddenPhoneDuplicate: boolean;
}

/**
 * Checks for duplicate email or phone across active leads and contacts WITHOUT
 * revealing ANY identifying details (name, ID, owner, status, count) of records
 * the caller does not have permission to view.
 */
export async function checkDuplicatesNonLeaking(
  actor: SessionUser,
  input: {
    emailNormalized?: string | null;
    phoneNormalized?: string | null;
    excludeLeadId?: string;
    excludeContactId?: string;
  },
): Promise<DuplicateCheckResult> {
  const email = input.emailNormalized && input.emailNormalized.length > 0 ? input.emailNormalized : null;
  const phone = input.phoneNormalized && input.phoneNormalized.length > 0 ? input.phoneNormalized : null;

  if (!email && !phone) {
    return {
      accessibleMatches: [],
      hasHiddenEmailDuplicate: false,
      hasHiddenPhoneDuplicate: false,
    };
  }

  const orConds: Array<Record<string, string>> = [];
  if (email) orConds.push({ emailNormalized: email });
  if (phone) orConds.push({ phoneNormalized: phone });

  const leadScope = leadScopeWhere(actor);
  const contactScope = contactScopeWhere(actor);

  const [accessibleLeads, accessibleContacts] = await Promise.all([
    prisma.lead.findMany({
      where: {
        ...leadScope,
        OR: orConds,
        ...(input.excludeLeadId ? { id: { not: input.excludeLeadId } } : {}),
      },
      take: 5,
      select: { id: true, fullName: true, emailNormalized: true, phoneNormalized: true },
    }),
    prisma.contact.findMany({
      where: {
        ...contactScope,
        OR: orConds,
        ...(input.excludeContactId ? { id: { not: input.excludeContactId } } : {}),
      },
      take: 5,
      select: { id: true, fullName: true, emailNormalized: true, phoneNormalized: true },
    }),
  ]);

  const accessibleMatches: DuplicateMatchSummary[] = [];
  for (const l of accessibleLeads) {
    const matchedOn: Array<"email" | "phone"> = [];
    if (email && l.emailNormalized === email) matchedOn.push("email");
    if (phone && l.phoneNormalized === phone) matchedOn.push("phone");
    accessibleMatches.push({
      id: l.id,
      entityType: "lead",
      displayName: l.fullName,
      matchedOn,
    });
  }
  for (const c of accessibleContacts) {
    const matchedOn: Array<"email" | "phone"> = [];
    if (email && c.emailNormalized === email) matchedOn.push("email");
    if (phone && c.phoneNormalized === phone) matchedOn.push("phone");
    accessibleMatches.push({
      id: c.id,
      entityType: "contact",
      displayName: c.fullName,
      matchedOn,
    });
  }

  // Only check hidden matches if caller is scoped (Sales Executive)
  let hasHiddenEmailDuplicate = false;
  let hasHiddenPhoneDuplicate = false;

  const isScoped = Boolean(leadScope.ownerId);
  if (isScoped) {
    const [hiddenLeadEmail, hiddenContactEmail, hiddenLeadPhone, hiddenContactPhone] =
      await Promise.all([
        email
          ? prisma.lead.findFirst({
              where: {
                deletedAt: null,
                ownerId: { not: actor.id },
                emailNormalized: email,
                ...(input.excludeLeadId ? { id: { not: input.excludeLeadId } } : {}),
              },
              select: { id: true },
            })
          : null,
        email
          ? prisma.contact.findFirst({
              where: {
                deletedAt: null,
                ownerId: { not: actor.id },
                emailNormalized: email,
                ...(input.excludeContactId ? { id: { not: input.excludeContactId } } : {}),
              },
              select: { id: true },
            })
          : null,
        phone
          ? prisma.lead.findFirst({
              where: {
                deletedAt: null,
                ownerId: { not: actor.id },
                phoneNormalized: phone,
                ...(input.excludeLeadId ? { id: { not: input.excludeLeadId } } : {}),
              },
              select: { id: true },
            })
          : null,
        phone
          ? prisma.contact.findFirst({
              where: {
                deletedAt: null,
                ownerId: { not: actor.id },
                phoneNormalized: phone,
                ...(input.excludeContactId ? { id: { not: input.excludeContactId } } : {}),
              },
              select: { id: true },
            })
          : null,
      ]);

    hasHiddenEmailDuplicate = Boolean(hiddenLeadEmail || hiddenContactEmail);
    hasHiddenPhoneDuplicate = Boolean(hiddenLeadPhone || hiddenContactPhone);
  }

  return {
    accessibleMatches,
    hasHiddenEmailDuplicate,
    hasHiddenPhoneDuplicate,
  };
}

/** Ensures a referenced companyId is accessible to the actor (prevents cross-user linking). */
export async function assertAccessibleCompany(
  actor: SessionUser,
  companyId: string,
  tx: Pick<typeof prisma, "company"> = prisma,
): Promise<void> {
  const company = await tx.company.findFirst({
    where: { id: companyId, ...companyScopeWhere(actor) },
    select: { id: true },
  });
  if (!company) {
    throw new BadRequestError("Selected company is invalid or inaccessible.", {
      companyId: ["Selected company is invalid or inaccessible."],
    });
  }
}

export async function listActiveUsersForSelect(): Promise<
  Array<{ id: string; name: string; email: string }>
> {
  return prisma.user.findMany({
    where: { isActive: true, deletedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true },
  });
}

export function buildOwnerFilter(
  actor: SessionUser,
  resource: Resource,
  requestedOwnerId: string | null,
): Prisma.StringFilter | string | undefined {
  if (resource === "leads" || resource === "companies" || resource === "contacts" || resource === "deals") {
    if (actor.role === "SALES_EXECUTIVE") {
      return actor.id;
    }
    if (requestedOwnerId && /^[0-9a-f-]{36}$/i.test(requestedOwnerId)) {
      return requestedOwnerId;
    }
  }
  return undefined;
}
