import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { companyScopeWhere } from "@/lib/authz";
import { canAssignOthers } from "@/lib/permissions";
import { listActiveUsersForSelect } from "@/lib/crm-service";
import { requirePagePermission } from "@/lib/session-guard";
import { ContactForm } from "@/components/crm/contact-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Add Contact",
};

export const dynamic = "force-dynamic";

export default async function NewContactPage() {
  const user = await requirePagePermission("contacts", "create");
  const assignOthers = canAssignOthers(user.role, "leads");

  const [companies, owners] = await Promise.all([
    prisma.company.findMany({
      where: companyScopeWhere(user),
      orderBy: { name: "asc" },
      take: 200,
      select: { id: true, name: true },
    }),
    assignOthers ? listActiveUsersForSelect() : Promise.resolve([]),
  ]);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Add Contact</h1>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Contact details</CardTitle>
        </CardHeader>
        <CardContent>
          <ContactForm
            mode="create"
            companies={companies}
            canAssignOthers={assignOthers}
            owners={owners.map((o) => ({ id: o.id, name: o.name }))}
          />
        </CardContent>
      </Card>
    </div>
  );
}
