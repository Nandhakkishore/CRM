import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { companyScopeWhere, contactScopeWhere } from "@/lib/authz";
import { listActiveUsersForSelect } from "@/lib/crm-service";
import { canAssignOthers } from "@/lib/permissions";
import { requirePagePermission } from "@/lib/session-guard";
import { DealForm } from "@/components/crm/deal-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Add Deal",
};

export const dynamic = "force-dynamic";

export default async function NewDealPage() {
  const user = await requirePagePermission("deals", "create");
  const assignOthers = canAssignOthers(user.role, "leads");

  const [companies, contacts, owners] = await Promise.all([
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
    assignOthers ? listActiveUsersForSelect() : Promise.resolve([]),
  ]);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Add Deal</h1>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Deal information</CardTitle>
        </CardHeader>
        <CardContent>
          <DealForm
            mode="create"
            companies={companies}
            contacts={contacts}
            canAssignOthers={assignOthers}
            owners={owners.map((o) => ({ id: o.id, name: o.name }))}
          />
        </CardContent>
      </Card>
    </div>
  );
}
