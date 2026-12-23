import Link from "next/link";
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
import { STAGE_BADGE_VARIANTS } from "@/lib/crm-constants";
import { formatDateTimeIST, formatINRFromPaise } from "@/lib/format";
import { canAssignOthers, canCreateRecord, canDelete } from "@/lib/permissions";
import { requirePagePermission } from "@/lib/session-guard";
import { isUuid } from "@/lib/utils";
import { ActivityTimeline } from "@/components/crm/activity-timeline";
import { ContactDetailClient } from "@/components/crm/contact-detail-client";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Contact Profile",
};

export const dynamic = "force-dynamic";

export default async function ContactDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const user = await requirePagePermission("contacts", "read");

  const contact = await prisma.contact.findFirst({
    where: { id, ...contactScopeWhere(user) },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      fullName: true,
      email: true,
      phone: true,
      jobTitle: true,
      companyId: true,
      company: { select: { name: true } },
      ownerId: true,
      owner: { select: { name: true } },
      updatedAt: true,
    },
  });
  if (!contact) notFound();

  const [companies, deals, tasks, activities, activityTotal, owners] = await Promise.all([
    prisma.company.findMany({
      where: companyScopeWhere(user),
      orderBy: { name: "asc" },
      take: 200,
      select: { id: true, name: true },
    }),
    prisma.deal.findMany({
      where: { contactId: id, ...dealScopeWhere(user) },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        title: true,
        valuePaise: true,
        stage: { select: { key: true, name: true } },
      },
    }),
    prisma.task.findMany({
      where: { contactId: id, ...taskScopeWhere(user) },
      orderBy: { dueAt: "asc" },
      take: 15,
      select: { id: true, title: true, status: true, dueAt: true },
    }),
    prisma.activity.findMany({
      where: { contactId: id, ...activityScopeWhere(user) },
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
      where: { contactId: id, ...activityScopeWhere(user) },
    }),
    canAssignOthers(user.role, "leads") ? listActiveUsersForSelect() : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-6">
      <ContactDetailClient
        contact={{
          id: contact.id,
          firstName: contact.firstName,
          lastName: contact.lastName,
          fullName: contact.fullName,
          email: contact.email,
          phone: contact.phone,
          jobTitle: contact.jobTitle,
          companyId: contact.companyId,
          companyName: contact.company?.name ?? null,
          ownerId: contact.ownerId,
          ownerName: contact.owner.name,
          updatedAt: contact.updatedAt.toISOString(),
        }}
        companies={companies}
        canEdit={canEditRecord(user, "contacts", contact.ownerId)}
        canDelete={canDelete(user.role, "contacts")}
        canAssignOthers={canAssignOthers(user.role, "leads")}
        owners={owners.map((o) => ({ id: o.id, name: o.name }))}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <span>Deals</span>
              <Badge variant="secondary">{deals.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {deals.length === 0 ? (
              <p className="text-sm text-slate-600">No related deals yet.</p>
            ) : (
              <ul className="divide-y divide-slate-200 text-sm">
                {deals.map((d) => (
                  <li key={d.id} className="py-2.5 flex items-center justify-between gap-2">
                    <Link href={`/deals/${d.id}`} className="font-medium text-[#14635c] hover:underline truncate">
                      {d.title}
                    </Link>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-medium text-slate-700">
                        {formatINRFromPaise(d.valuePaise)}
                      </span>
                      <Badge variant={STAGE_BADGE_VARIANTS[d.stage.key]}>{d.stage.name}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <ActivityTimeline
          entityLinks={{
            contactId: contact.id,
            ...(contact.companyId ? { companyId: contact.companyId } : {}),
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

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <span>Tasks</span>
              <Badge variant="secondary">{tasks.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {tasks.length === 0 ? (
              <p className="text-sm text-slate-600">No tasks linked to this contact yet.</p>
            ) : (
              <ul className="divide-y divide-slate-200 text-sm">
                {tasks.map((t) => (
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
