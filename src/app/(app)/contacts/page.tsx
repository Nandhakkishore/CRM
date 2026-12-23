import Link from "next/link";
import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { Contact2, Plus } from "lucide-react";
import { prisma } from "@/lib/db";
import { contactScopeWhere } from "@/lib/authz";
import { buildOwnerFilter, listActiveUsersForSelect } from "@/lib/crm-service";
import { normalizeEmail, normalizePhone } from "@/lib/normalize";
import { canCreateRecord, canReadAll } from "@/lib/permissions";
import { requirePagePermission } from "@/lib/session-guard";
import { parsePagination } from "@/lib/utils";
import { SimpleSearchBar } from "@/components/crm/simple-search-bar";
import { Pagination } from "@/components/crm/pagination";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Contacts",
};

export const dynamic = "force-dynamic";

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePagePermission("contacts", "read");
  const sp = await searchParams;
  const getParam = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]) ?? "";
  const q = getParam("q").trim();
  const owner = getParam("owner").trim();
  const { page, pageSize, skip } = parsePagination(sp.page, 25);

  const showOwnerFilter = canReadAll(user.role, "contacts");
  const ownerFilter = buildOwnerFilter(user, "contacts", owner || null);

  const where: Prisma.ContactWhereInput = {
    ...contactScopeWhere(user),
    ...(ownerFilter ? { ownerId: ownerFilter } : {}),
    ...(q
      ? {
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { emailNormalized: { contains: normalizeEmail(q) } },
            ...(normalizePhone(q).length >= 3
              ? [{ phoneNormalized: { contains: normalizePhone(q) } }]
              : []),
          ],
        }
      : {}),
  };

  const [total, contacts, owners] = await Promise.all([
    prisma.contact.count({ where }),
    prisma.contact.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: pageSize,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        jobTitle: true,
        company: { select: { id: true, name: true } },
        owner: { select: { name: true } },
      },
    }),
    showOwnerFilter ? listActiveUsersForSelect() : Promise.resolve([]),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const canCreate = canCreateRecord(user.role, "contacts");

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Contacts</h1>
          <p className="text-sm text-slate-600">
            {total.toLocaleString("en-IN")} {total === 1 ? "contact" : "contacts"}
          </p>
        </div>
        {canCreate ? (
          <Button asChild>
            <Link href="/contacts/new">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Contact
            </Link>
          </Button>
        ) : null}
      </div>

      <SimpleSearchBar
        basePath="/contacts"
        placeholder="Search name, email, phone…"
        initialQ={q}
        initialOwner={owner}
        owners={owners.map((o) => ({ id: o.id, name: o.name }))}
        showOwnerFilter={showOwnerFilter}
      />

      {contacts.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <Contact2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">No contacts found</h2>
            <p className="mt-1 max-w-sm text-sm text-slate-600">
              Contacts are created directly or automatically when you convert a lead.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {contacts.map((c) => (
              <Card key={c.id}>
                <CardContent className="p-4 space-y-1.5">
                  <Link
                    href={`/contacts/${c.id}`}
                    className="font-semibold text-[#14635c] hover:underline block truncate"
                  >
                    {c.fullName}
                  </Link>
                  <p className="text-xs text-slate-600 truncate">
                    {c.company?.name ?? c.email ?? c.phone ?? "—"}
                  </p>
                  <p className="text-xs text-slate-500 pt-1 border-t border-slate-100">
                    Owner: {c.owner.name}
                  </p>
                </CardContent>
              </Card>
            ))}
            <Card>
              <Pagination
                basePath="/contacts"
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
                      <th className="px-4 py-3">Contact</th>
                      <th className="px-4 py-3">Company</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Phone</th>
                      <th className="px-4 py-3">Owner</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {contacts.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <Link
                            href={`/contacts/${c.id}`}
                            className="font-medium text-[#14635c] hover:underline"
                          >
                            {c.fullName}
                          </Link>
                          {c.jobTitle ? <p className="text-xs text-slate-500">{c.jobTitle}</p> : null}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {c.company ? (
                            <Link href={`/companies/${c.company.id}`} className="hover:underline">
                              {c.company.name}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700">{c.email ?? "—"}</td>
                        <td className="px-4 py-3 text-slate-700">{c.phone ?? "—"}</td>
                        <td className="px-4 py-3 text-slate-700">{c.owner.name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                basePath="/contacts"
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
