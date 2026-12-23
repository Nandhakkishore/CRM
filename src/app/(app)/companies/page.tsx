import Link from "next/link";
import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { Building2, Plus } from "lucide-react";
import { prisma } from "@/lib/db";
import { companyScopeWhere } from "@/lib/authz";
import { buildOwnerFilter, listActiveUsersForSelect } from "@/lib/crm-service";
import { canCreateRecord, canReadAll } from "@/lib/permissions";
import { requirePagePermission } from "@/lib/session-guard";
import { parsePagination } from "@/lib/utils";
import { SimpleSearchBar } from "@/components/crm/simple-search-bar";
import { Pagination } from "@/components/crm/pagination";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Companies",
};

export const dynamic = "force-dynamic";

export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePagePermission("companies", "read");
  const sp = await searchParams;
  const getParam = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]) ?? "";
  const q = getParam("q").trim();
  const owner = getParam("owner").trim();
  const { page, pageSize, skip } = parsePagination(sp.page, 25);

  const showOwnerFilter = canReadAll(user.role, "companies");
  const ownerFilter = buildOwnerFilter(user, "companies", owner || null);

  const where: Prisma.CompanyWhereInput = {
    ...companyScopeWhere(user),
    ...(ownerFilter ? { ownerId: ownerFilter } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { domain: { contains: q, mode: "insensitive" } },
            { industry: { contains: q, mode: "insensitive" } },
            { city: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, companies, owners] = await Promise.all([
    prisma.company.count({ where }),
    prisma.company.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: pageSize,
      select: {
        id: true,
        name: true,
        domain: true,
        industry: true,
        city: true,
        owner: { select: { name: true } },
        _count: {
          select: {
            contacts: { where: { deletedAt: null } },
            deals: { where: { deletedAt: null } },
          },
        },
      },
    }),
    showOwnerFilter ? listActiveUsersForSelect() : Promise.resolve([]),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const canCreate = canCreateRecord(user.role, "companies");

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Companies</h1>
          <p className="text-sm text-slate-600">
            {total.toLocaleString("en-IN")} {total === 1 ? "company" : "companies"}
          </p>
        </div>
        {canCreate ? (
          <Button asChild>
            <Link href="/companies/new">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Company
            </Link>
          </Button>
        ) : null}
      </div>

      <SimpleSearchBar
        basePath="/companies"
        placeholder="Search name, domain, industry, city…"
        initialQ={q}
        initialOwner={owner}
        owners={owners.map((o) => ({ id: o.id, name: o.name }))}
        showOwnerFilter={showOwnerFilter}
      />

      {companies.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <Building2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">No companies found</h2>
            <p className="mt-1 max-w-sm text-sm text-slate-600">
              Companies are created directly or automatically when you convert a lead.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {companies.map((c) => (
              <Card key={c.id}>
                <CardContent className="p-4 space-y-1.5">
                  <Link
                    href={`/companies/${c.id}`}
                    className="font-semibold text-[#14635c] hover:underline block truncate"
                  >
                    {c.name}
                  </Link>
                  <p className="text-xs text-slate-600 truncate">
                    {[c.industry, c.city].filter(Boolean).join(" · ") || c.domain || "—"}
                  </p>
                  <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-100">
                    <span>{c.owner.name}</span>
                    <span>
                      {c._count.contacts} contacts &middot; {c._count.deals} deals
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
            <Card>
              <Pagination
                basePath="/companies"
                page={page}
                totalPages={totalPages}
                total={total}
                pageSize={pageSize}
                searchParams={{ q, owner }}
              />
            </Card>
          </div>

          <Card className="hidden overflow-hidden md:block">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Company</th>
                      <th className="px-4 py-3">Industry</th>
                      <th className="px-4 py-3">City</th>
                      <th className="px-4 py-3">Contacts</th>
                      <th className="px-4 py-3">Deals</th>
                      <th className="px-4 py-3">Owner</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {companies.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <Link
                            href={`/companies/${c.id}`}
                            className="font-medium text-[#14635c] hover:underline"
                          >
                            {c.name}
                          </Link>
                          {c.domain ? <p className="text-xs text-slate-500">{c.domain}</p> : null}
                        </td>
                        <td className="px-4 py-3 text-slate-700">{c.industry ?? "—"}</td>
                        <td className="px-4 py-3 text-slate-700">{c.city ?? "—"}</td>
                        <td className="px-4 py-3 text-slate-700">{c._count.contacts}</td>
                        <td className="px-4 py-3 text-slate-700">{c._count.deals}</td>
                        <td className="px-4 py-3 text-slate-700">{c.owner.name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                basePath="/companies"
                page={page}
                totalPages={totalPages}
                total={total}
                pageSize={pageSize}
                searchParams={{ q, owner }}
              />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
