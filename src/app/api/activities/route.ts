import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { activityScopeWhere } from "@/lib/authz";
import {
  BadRequestError,
  handleApiError,
  privateJsonResponse,
} from "@/lib/errors";
import {
  assertAccessibleLinkedEntities,
  parseDateTimeFlexible,
} from "@/lib/phase3-helpers";
import { requireApiPermission } from "@/lib/session-guard";
import { isUuid, parsePagination } from "@/lib/utils";
import { createActivitySchema } from "@/lib/validators/phase3";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { user } = await requireApiPermission(request, "activities", "read");
    const url = new URL(request.url);
    const { page, pageSize, skip } = parsePagination(url.searchParams.get("page"), 15);

    const leadId = url.searchParams.get("leadId");
    const companyId = url.searchParams.get("companyId");
    const contactId = url.searchParams.get("contactId");
    const dealId = url.searchParams.get("dealId");

    if (leadId && !isUuid(leadId)) throw new BadRequestError("Invalid leadId.");
    if (companyId && !isUuid(companyId)) throw new BadRequestError("Invalid companyId.");
    if (contactId && !isUuid(contactId)) throw new BadRequestError("Invalid contactId.");
    if (dealId && !isUuid(dealId)) throw new BadRequestError("Invalid dealId.");

    const where: Prisma.ActivityWhereInput = {
      ...activityScopeWhere(user),
      ...(leadId ? { leadId } : {}),
      ...(companyId ? { companyId } : {}),
      ...(contactId ? { contactId } : {}),
      ...(dealId ? { dealId } : {}),
    };

    const [total, items] = await Promise.all([
      prisma.activity.count({ where }),
      prisma.activity.findMany({
        where,
        orderBy: { occurredAt: "desc" },
        skip,
        take: pageSize,
        select: {
          id: true,
          type: true,
          subject: true,
          body: true,
          occurredAt: true,
          followUpAt: true,
          owner: { select: { name: true } },
          lead: { select: { id: true, fullName: true } },
          deal: { select: { id: true, title: true } },
        },
      }),
    ]);

    return privateJsonResponse({
      items: items.map((a) => ({
        id: a.id,
        type: a.type,
        subject: a.subject,
        body: a.body,
        occurredAt: a.occurredAt.toISOString(),
        followUpAt: a.followUpAt?.toISOString() ?? null,
        ownerName: a.owner.name,
        lead: a.lead,
        deal: a.deal,
      })),
      page,
      pageSize,
      total,
      hasMore: skip + items.length < total,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const { user, meta } = await requireApiPermission(request, "activities", "create");
    const body: unknown = await request.json();
    const parsed = createActivitySchema.parse(body);

    const occurredAt = parseDateTimeFlexible(parsed.occurredAt) ?? new Date();
    const followUpAt = parsed.followUpAt ? parseDateTimeFlexible(parsed.followUpAt) : null;
    if (parsed.followUpAt && !followUpAt) {
      throw new BadRequestError("Invalid follow-up date/time.", {
        followUpAt: ["Enter a valid follow-up date and time."],
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const links = await assertAccessibleLinkedEntities(
        user,
        {
          leadId: parsed.leadId,
          companyId: parsed.companyId,
          contactId: parsed.contactId,
          dealId: parsed.dealId,
        },
        tx,
      );

      const activity = await tx.activity.create({
        data: {
          type: parsed.type,
          subject: parsed.subject,
          body: parsed.body ?? null,
          occurredAt,
          followUpAt,
          ...links,
          ownerId: user.id,
          createdById: user.id,
        },
        select: {
          id: true,
          type: true,
          subject: true,
          body: true,
          occurredAt: true,
          followUpAt: true,
        },
      });

      let followUpTask: { id: string; title: string; dueAt: Date | null } | null = null;
      if (followUpAt) {
        const taskTitle = parsed.followUpTitle ?? `Follow up: ${parsed.subject}`;
        followUpTask = await tx.task.create({
          data: {
            title: taskTitle.slice(0, 180),
            description: parsed.body ?? null,
            dueAt: followUpAt,
            priority: parsed.followUpPriority,
            status: "TODO",
            assigneeId: user.id,
            createdById: user.id,
            sourceActivityId: activity.id,
            ...links,
          },
          select: { id: true, title: true, dueAt: true },
        });
      }

      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: "activity.created",
          outcome: "SUCCESS",
          entityType: "activity",
          entityId: activity.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: {
            type: activity.type,
            createdFollowUpTask: Boolean(followUpTask),
          },
        },
        tx,
      );

      return { activity, followUpTask };
    });

    return privateJsonResponse(
      {
        activity: {
          ...result.activity,
          occurredAt: result.activity.occurredAt.toISOString(),
          followUpAt: result.activity.followUpAt?.toISOString() ?? null,
          ownerName: user.name,
        },
        followUpTask: result.followUpTask
          ? {
              ...result.followUpTask,
              dueAt: result.followUpTask.dueAt?.toISOString() ?? null,
            }
          : null,
      },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
