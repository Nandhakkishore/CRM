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
import { CompanyDetailClient } from "@/components/crm/company-detail-client";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Company Profile",
};

export const dynamic = "force-dynamic";

export default async function CompanyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const user = await requirePagePermission("companies", "read");

  const company = await prisma.company.findFirst({
    where: { id, ...companyScopeWhere(user) },
    select: {
      id: true,
      name: true,
      domain: true,
      industry: true,
      website: true,
      phone: true,
      address: true,
      city: true,
      state: true,
      postalCode: true,
      ownerId: true,
      owner: { select: { name: true } },
      updatedAt: true,
    },
  });
  if (!company) notFound();

  const [contacts, deals, tasks, activities, activityTotal, owners] = await Promise.all([
    prisma.contact.findMany({
      where: { companyId: id, ...contactScopeWhere(user) },
      orderBy: { fullName: "asc" },
      take: 25,
      select: { id: true, fullName: true, jobTitle: true, email: true },
    }),
    prisma.deal.findMany({
      where: { companyId: id, ...dealScopeWhere(user) },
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
      where: { companyId: id, ...taskScopeWhere(user) },
      orderBy: { dueAt: "asc" },
      take: 15,
      select: { id: true, title: true, status: true, dueAt: true },
    }),
    prisma.activity.findMany({
      where: { companyId: id, ...activityScopeWhere(user) },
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
      where: { companyId: id, ...activityScopeWhere(user) },
    }),
    canAssignOthers(user.role, "leads") ? listActiveUsersForSelect() : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-6">
      <CompanyDetailClient
        company={{
          id: company.id,
          name: company.name,
          domain: company.domain,
          industry: company.industry,
          website: company.website,
          phone: company.phone,
          address: company.address,
          city: company.city,
          state: company.state,
          postalCode: company.postalCode,
          ownerId: company.ownerId,
          ownerName: company.owner.name,
          updatedAt: company.updatedAt.toISOString(),
        }}
        canEdit={canEditRecord(user, "companies", company.ownerId)}
        canDelete={canDelete(user.role, "companies")}
        canAssignOthers={canAssignOthers(user.role, "leads")}
        owners={owners.map((o) => ({ id: o.id, name: o.name }))}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <span>Contacts</span>
              <Badge variant="secondary">{contacts.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {contacts.length === 0 ? (
              <p className="text-sm text-slate-600">No related contacts yet.</p>
            ) : (
              <ul className="divide-y divide-slate-200 text-sm">
                {contacts.map((c) => (
                  <li key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                    <Link href={`/contacts/${c.id}`} className="font-medium text-[#14635c] hover:underline truncate">
                      {c.fullName}
                    </Link>
                    <span className="text-xs text-slate-500 truncate">{c.jobTitle ?? c.email ?? ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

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
          entityLinks={{ companyId: company.id }}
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

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <span>Tasks</span>
              <Badge variant="secondary">{tasks.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {tasks.length === 0 ? (
              <p className="text-sm text-slate-600">No tasks linked to this company yet.</p>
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
