import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import {
  activityScopeWhere,
  canEditRecord,
  companyScopeWhere,
  contactScopeWhere,
  dealScopeWhere,
  taskScopeWhere,
} from "@/lib/authz";
import { listActiveUsersForSelect } from "@/lib/crm-service";
import {
  formatDateTimeIST,
  formatINRFromPaise,
  paiseToRupeesString,
} from "@/lib/format";
import { canAssignOthers, canCreateRecord, canDelete } from "@/lib/permissions";
import { requirePagePermission } from "@/lib/session-guard";
import { isUuid } from "@/lib/utils";
import { ActivityTimeline } from "@/components/crm/activity-timeline";
import { DealDetailClient } from "@/components/crm/deal-detail-client";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Deal Details",
};

export const dynamic = "force-dynamic";

export default async function DealDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const user = await requirePagePermission("deals", "read");

  const deal = await prisma.deal.findFirst({
    where: { id, ...dealScopeWhere(user) },
    select: {
      id: true,
      title: true,
      valuePaise: true,
      expectedCloseDate: true,
      closedAt: true,
      lostReason: true,
      companyId: true,
      company: { select: { name: true } },
      contactId: true,
      contact: { select: { fullName: true } },
      sourceLeadId: true,
      ownerId: true,
      owner: { select: { name: true } },
      stage: { select: { key: true, name: true } },
      updatedAt: true,
    },
  });
  if (!deal) notFound();

  const [companies, contacts, activities, activityTotal, tasks, owners] = await Promise.all([
    prisma.company.findMany({
      where: companyScopeWhere(user),
      orderBy: { name: "asc" },
      take: 200,
      select: { id: true, name: true },
    }),
    prisma.contact.findMany({
      where: contactScopeWhere(user),
      orderBy: { fullName: "asc" },
      take: 200,
      select: { id: true, fullName: true },
    }),
    prisma.activity.findMany({
      where: { dealId: id, ...activityScopeWhere(user) },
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
    }),
    prisma.activity.count({
      where: { dealId: id, ...activityScopeWhere(user) },
    }),
    prisma.task.findMany({
      where: { dealId: id, ...taskScopeWhere(user) },
      orderBy: { dueAt: "asc" },
      take: 15,
      select: { id: true, title: true, status: true, dueAt: true },
    }),
    canAssignOthers(user.role, "leads") ? listActiveUsersForSelect() : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-6">
      <DealDetailClient
        deal={{
          id: deal.id,
          title: deal.title,
          valueRupees: paiseToRupeesString(deal.valuePaise),
          valueFormatted: formatINRFromPaise(deal.valuePaise),
          stageKey: deal.stage.key,
          stageName: deal.stage.name,
          expectedCloseDate: deal.expectedCloseDate?.toISOString().slice(0, 10) ?? null,
          closedAt: deal.closedAt?.toISOString() ?? null,
          lostReason: deal.lostReason,
          companyId: deal.companyId,
          companyName: deal.company?.name ?? null,
          contactId: deal.contactId,
          contactName: deal.contact?.fullName ?? null,
          sourceLeadId: deal.sourceLeadId,
          ownerId: deal.ownerId,
          ownerName: deal.owner.name,
          updatedAt: deal.updatedAt.toISOString(),
        }}
        companies={companies}
        contacts={contacts}
        canEdit={canEditRecord(user, "deals", deal.ownerId)}
        canDelete={canDelete(user.role, "deals")}
        canAssignOthers={canAssignOthers(user.role, "leads")}
        owners={owners.map((o) => ({ id: o.id, name: o.name }))}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ActivityTimeline
            entityLinks={{
              dealId: deal.id,
              ...(deal.companyId ? { companyId: deal.companyId } : {}),
              ...(deal.contactId ? { contactId: deal.contactId } : {}),
            }}
            initialItems={activities.map((a) => ({
              id: a.id,
              type: a.type,
              subject: a.subject,
              body: a.body,
              occurredAt: a.occurredAt.toISOString(),
              followUpAt: a.followUpAt?.toISOString() ?? null,
              ownerName: a.owner.name,
            }))}
            initialTotal={activityTotal}
            canCreate={canCreateRecord(user.role, "activities")}
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <span>Tasks</span>
              <Badge variant="secondary">{tasks.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {tasks.length === 0 ? (
              <p className="text-sm text-slate-600">
                No tasks yet. Log an activity with a follow-up date to create one automatically.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200 text-sm">
                {tasks.map((t) => (
                  <li key={t.id} className="py-2.5 space-y-0.5">
                    <p className="font-medium text-slate-900">{t.title}</p>
                    <p className="text-xs text-slate-500">
                      {t.status} &middot; {t.dueAt ? formatDateTimeIST(t.dueAt) : "No due date"}
                    </p>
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
