import type { Metadata } from "next";
import { canAssignOthers } from "@/lib/permissions";
import { listActiveUsersForSelect } from "@/lib/crm-service";
import { requirePagePermission } from "@/lib/session-guard";
import { LeadForm } from "@/components/crm/lead-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Add Lead",
};

export const dynamic = "force-dynamic";

export default async function NewLeadPage() {
  const user = await requirePagePermission("leads", "create");
  const assignOthers = canAssignOthers(user.role, "leads");
  const owners = assignOthers ? await listActiveUsersForSelect() : [];

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Add Lead</h1>
        <p className="text-sm text-slate-600">
          Only first name is required to start tracking a lead.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Lead information</CardTitle>
          <CardDescription>
            We will warn you automatically if an email or phone number matches an existing record.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LeadForm
            mode="create"
            canAssignOthers={assignOthers}
            owners={owners.map((o) => ({ id: o.id, name: o.name }))}
          />
        </CardContent>
      </Card>
    </div>
  );
}
