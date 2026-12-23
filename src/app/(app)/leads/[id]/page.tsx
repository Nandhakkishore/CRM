import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { canEditRecord, leadScopeWhere } from "@/lib/authz";
import { listActiveUsersForSelect } from "@/lib/crm-service";
import { getLeadSourceLabel, getLeadStatusMeta } from "@/lib/crm-constants";
import { formatDateTimeIST } from "@/lib/format";
import { canAssignOthers, canCreateRecord, canDelete, hasGrant } from "@/lib/permissions";
import { requirePagePermission } from "@/lib/session-guard";
import { isUuid } from "@/lib/utils";
import { ActivityTimeline } from "@/components/crm/activity-timeline";
import { LeadDetailClient } from "@/components/crm/lead-detail-client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Lead Details",
};

export const dynamic = "force-dynamic";

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const user = await requirePagePermission("leads", "read");

  const lead = await prisma.lead.findFirst({
    where: { id, ...leadScopeWhere(user) },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      fullName: true,
      companyName: true,
      email: true,
      phone: true,
      source: true,
      status: true,
      notes: true,
      ownerId: true,
      owner: { select: { name: true } },
      convertedAt: true,
      convertedCompanyId: true,
      convertedContactId: true,
      convertedDealId: true,
      createdAt: true,
      updatedAt: true,
      activities: {
        where: { deletedAt: null },
        orderBy: { occurredAt: "desc" },
        take: 15,
        select: {
          id: true,
          type: true,
          subject: true,
          body: true,
          occurredAt: true,
          followUpAt: true,
          owner: { select: { name: true } },
        },
      },
      _count: {
        select: {
          activities: { where: { deletedAt: null } },
        },
      },
      tasks: {
        where: { deletedAt: null },
        orderBy: { dueAt: "asc" },
        take: 10,
        select: { id: true, title: true, status: true, priority: true, dueAt: true },
      },
    },
  });

  if (!lead) notFound();

  const statusMeta = getLeadStatusMeta(lead.status);
  const assignOthers = canAssignOthers(user.role, "leads");
  const owners = assignOthers ? await listActiveUsersForSelect() : [];
  const editable = canEditRecord(user, "leads", lead.ownerId);

  return (
    <div className="space-y-6">
      <LeadDetailClient
        lead={{
          id: lead.id,
          firstName: lead.firstName,
          lastName: lead.lastName,
          fullName: lead.fullName,
          companyName: lead.companyName,
          email: lead.email,
          phone: lead.phone,
          source: lead.source,
          sourceLabel: getLeadSourceLabel(lead.source),
          status: lead.status,
          statusLabel: statusMeta.label,
          statusVariant: statusMeta.badgeVariant,
          notes: lead.notes,
          ownerId: lead.ownerId,
          ownerName: lead.owner.name,
          convertedAt: lead.convertedAt?.toISOString() ?? null,
          convertedCompanyId: lead.convertedCompanyId,
          convertedContactId: lead.convertedContactId,
          convertedDealId: lead.convertedDealId,
          createdAt: lead.createdAt.toISOString(),
          updatedAt: lead.updatedAt.toISOString(),
        }}
        canEdit={editable}
        canDelete={canDelete(user.role, "leads")}
        canConvert={editable && hasGrant(user.role, "leads", "convert")}
        canAssignOthers={assignOthers}
        owners={owners.map((o) => ({ id: o.id, name: o.name }))}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ActivityTimeline
            entityLinks={{ leadId: lead.id }}
            initialItems={lead.activities.map((a) => ({
              id: a.id,
              type: a.type,
              subject: a.subject,
              body: a.body,
              occurredAt: a.occurredAt.toISOString(),
              followUpAt: a.followUpAt?.toISOString() ?? null,
              ownerName: a.owner.name,
            }))}
            initialTotal={lead._count.activities}
            canCreate={canCreateRecord(user.role, "activities")}
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Related Tasks</CardTitle>
          </CardHeader>
          <CardContent>
            {lead.tasks.length === 0 ? (
              <p className="text-sm text-slate-600">No tasks linked to this lead yet.</p>
            ) : (
              <ul className="divide-y divide-slate-200 text-sm">
                {lead.tasks.map((t) => (
                  <li key={t.id} className="py-2.5 flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-slate-900">{t.title}</span>
                    <span className="text-xs text-slate-500 shrink-0">
                      {t.dueAt ? formatDateTimeIST(t.dueAt) : t.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
