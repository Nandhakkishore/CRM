import type { Metadata } from "next";
import { canAssignOthers } from "@/lib/permissions";
import { listActiveUsersForSelect } from "@/lib/crm-service";
import { requirePagePermission } from "@/lib/session-guard";
import { CompanyForm } from "@/components/crm/company-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Add Company",
};

export const dynamic = "force-dynamic";

export default async function NewCompanyPage() {
  const user = await requirePagePermission("companies", "create");
  const assignOthers = canAssignOthers(user.role, "leads");
  const owners = assignOthers ? await listActiveUsersForSelect() : [];

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Add Company</h1>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Company details</CardTitle>
        </CardHeader>
        <CardContent>
          <CompanyForm
            mode="create"
            canAssignOthers={assignOthers}
            owners={owners.map((o) => ({ id: o.id, name: o.name }))}
          />
        </CardContent>
      </Card>
    </div>
  );
}
