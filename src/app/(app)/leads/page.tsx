import Link from "next/link";
import type { Metadata } from "next";
import type { LeadSource, LeadStatus, Prisma } from "@prisma/client";
import { Plus, Users } from "lucide-react";
import { prisma } from "@/lib/db";
import { leadScopeWhere } from "@/lib/authz";
import { buildOwnerFilter, listActiveUsersForSelect } from "@/lib/crm-service";
import { getLeadSourceLabel, getLeadStatusMeta } from "@/lib/crm-constants";
import { formatDateIST, istDateStringToUTCEnd, istDateStringToUTCStart } from "@/lib/format";
import { normalizeEmail, normalizePhone } from "@/lib/normalize";
import { canCreateRecord, canReadAll } from "@/lib/permissions";
import { requirePagePermission } from "@/lib/session-guard";
import { parsePagination } from "@/lib/utils";
import { LeadsFilters } from "@/components/crm/leads-filters";
import { Pagination } from "@/components/crm/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Leads",
};

export const dynamic = "force-dynamic";

const ALLOWED_SORTS: Record<string, keyof Prisma.LeadOrderByWithRelationInput> = {
  createdAt: "createdAt",
  updatedAt: "updatedAt",
  fullName: "fullName",
  companyName: "companyName",
  status: "status",
  source: "source",
};

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePagePermission("leads", "read");
  const sp = await searchParams;
  const getParam = (key: string) => (Array.isArray(sp[key]) ? sp[key][0] : sp[key]) ?? "";

  const q = getParam("q").trim();
  const status = getParam("status").trim();
  const source = getParam("source").trim();
  const owner = getParam("owner").trim();
  const dateFrom = getParam("dateFrom").trim();
  const dateTo = getParam("dateTo").trim();
  const sort = getParam("sort").trim() || "createdAt";
  const dir = getParam("dir") === "asc" ? "asc" : "desc";
  const { page, pageSize, skip } = parsePagination(sp.page, 25);

  const sortField = ALLOWED_SORTS[sort] ?? "createdAt";
  const showOwnerFilter = canReadAll(user.role, "leads");
  const ownerFilter = buildOwnerFilter(user, "leads", owner || null);

  const createdAtFilter: Prisma.DateTimeFilter = {};
  if (dateFrom) {
    const start = istDateStringToUTCStart(dateFrom);
    if (start) createdAtFilter.gte = start;
  }
  if (dateTo) {
    const end = istDateStringToUTCEnd(dateTo);
    if (end) createdAtFilter.lte = end;
  }

  const where: Prisma.LeadWhereInput = {
    ...leadScopeWhere(user),
    ...(ownerFilter ? { ownerId: ownerFilter } : {}),
    ...(["NEW", "CONTACTED", "QUALIFIED", "UNQUALIFIED", "CONVERTED"].includes(status)
      ? { status: status as LeadStatus }
      : {}),
    ...([
      "WEBSITE",
      "REFERRAL",
      "COLD_CALL",
      "SOCIAL_MEDIA",
      "EMAIL_CAMPAIGN",
      "EVENT",
      "PARTNER",
      "OTHER",
    ].includes(source)
      ? { source: source as LeadSource }
      : {}),
    ...(Object.keys(createdAtFilter).length > 0 ? { createdAt: createdAtFilter } : {}),
    ...(q
      ? {
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { companyName: { contains: q, mode: "insensitive" } },
            { emailNormalized: { contains: normalizeEmail(q) } },
            ...(normalizePhone(q).length >= 3
              ? [{ phoneNormalized: { contains: normalizePhone(q) } }]
              : []),
          ],
        }
      : {}),
  };

  const [total, leads, owners] = await Promise.all([
    prisma.lead.count({ where }),
    prisma.lead.findMany({
      where,
      orderBy: { [sortField]: dir },
      skip,
      take: pageSize,
      select: {
        id: true,
        fullName: true,
        companyName: true,
        email: true,
        phone: true,
        source: true,
        status: true,
        owner: { select: { name: true } },
        createdAt: true,
      },
    }),
    showOwnerFilter ? listActiveUsersForSelect() : Promise.resolve([]),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const canCreate = canCreateRecord(user.role, "leads");

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Leads</h1>
          <p className="text-sm text-slate-600">
            {total.toLocaleString("en-IN")} {total === 1 ? "lead" : "leads"} matching your view
          </p>
        </div>
        {canCreate ? (
          <Button asChild>
            <Link href="/leads/new">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Lead
            </Link>
          </Button>
        ) : null}
      </div>

      <LeadsFilters
        initialQ={q}
        initialStatus={status}
        initialSource={source}
        initialOwner={owner}
        initialSort={sort}
        initialDir={dir}
        owners={owners.map((o) => ({ id: o.id, name: o.name }))}
        showOwnerFilter={showOwnerFilter}
      />

      {leads.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <Users className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">No leads found</h2>
            <p className="mt-1 max-w-sm text-sm text-slate-600">
              {q || status || source || owner
                ? "Try clearing or adjusting your filters to see more leads."
                : "Get started by adding your first lead to track prospects and conversions."}
            </p>
            {canCreate ? (
              <Button className="mt-4" asChild>
                <Link href="/leads/new">Add Lead</Link>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Mobile Card List */}
          <div className="space-y-3 md:hidden">
            {leads.map((l) => {
              const meta = getLeadStatusMeta(l.status);
              return (
                <Card key={l.id}>
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/leads/${l.id}`}
                        className="font-semibold text-[#14635c] hover:underline truncate"
                      >
                        {l.fullName}
                      </Link>
                      <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
                    </div>
                    <p className="text-xs text-slate-600 truncate">
                      {l.companyName ?? "No company"} &middot; {getLeadSourceLabel(l.source)}
                    </p>
                    <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-100">
                      <span className="truncate">{l.owner.name}</span>
                      <span>{formatDateIST(l.createdAt)}</span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
            <Card>
              <Pagination
                basePath="/leads"
                page={page}
                totalPages={totalPages}
                total={total}
                pageSize={pageSize}
                searchParams={{ q, status, source, owner, dateFrom, dateTo, sort, dir }}
              />
            </Card>
          </div>

          {/* Desktop Table */}
          <Card className="hidden overflow-hidden md:block">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Lead</th>
                      <th className="px-4 py-3">Company</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Source</th>
                      <th className="px-4 py-3">Owner</th>
                      <th className="px-4 py-3">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {leads.map((l) => {
                      const meta = getLeadStatusMeta(l.status);
                      return (
                        <tr key={l.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <Link
                              href={`/leads/${l.id}`}
                              className="font-medium text-[#14635c] hover:underline"
                            >
                              {l.fullName}
                            </Link>
                            {l.email || l.phone ? (
                              <p className="text-xs text-slate-500">
                                {l.email ?? l.phone}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 text-slate-700">{l.companyName ?? "—"}</td>
                          <td className="px-4 py-3">
                            <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {getLeadSourceLabel(l.source)}
                          </td>
                          <td className="px-4 py-3 text-slate-700">{l.owner.name}</td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {formatDateIST(l.createdAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                basePath="/leads"
                page={page}
                totalPages={totalPages}
                total={total}
                pageSize={pageSize}
                searchParams={{ q, status, source, owner, dateFrom, dateTo, sort, dir }}
              />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
