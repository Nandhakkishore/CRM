"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Trash2 } from "lucide-react";
import { CompanyForm } from "@/components/crm/company-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { formatDateTimeIST } from "@/lib/format";

export interface CompanyDetailData {
  id: string;
  name: string;
  domain: string | null;
  industry: string | null;
  website: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  ownerId: string;
  ownerName: string;
  updatedAt: string;
}

export function CompanyDetailClient({
  company,
  canEdit,
  canDelete,
  canAssignOthers,
  owners,
}: {
  company: CompanyDetailData;
  canEdit: boolean;
  canDelete: boolean;
  canAssignOthers: boolean;
  owners: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const [editing, setEditing] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  async function handleDelete() {
    setDeleting(true);
    try {
      const res = await fetch(`/api/companies/${company.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to delete company.");
        return;
      }
      toast.success("Company deleted.");
      router.push("/companies");
      router.refresh();
    } catch {
      toast.error("Network error while deleting company.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{company.name}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {company.industry ? `${company.industry} · ` : ""}Owner: {company.ownerName} &middot; Updated{" "}
            {formatDateTimeIST(company.updatedAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEdit ? (
            <Button variant="outline" onClick={() => setEditing((p) => !p)}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
              {editing ? "Close edit" : "Edit"}
            </Button>
          ) : null}
          {canDelete ? (
            <Button variant="outline" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="h-4 w-4 text-red-700" aria-hidden="true" />
              Delete
            </Button>
          ) : null}
        </div>
      </div>

      {editing ? (
        <Card>
          <CardHeader>
            <CardTitle>Edit company</CardTitle>
          </CardHeader>
          <CardContent>
            <CompanyForm
              mode="edit"
              companyId={company.id}
              canAssignOthers={canAssignOthers}
              owners={owners}
              initialValues={{
                name: company.name,
                domain: company.domain ?? "",
                industry: company.industry ?? "",
                website: company.website ?? "",
                phone: company.phone ?? "",
                address: company.address ?? "",
                city: company.city ?? "",
                state: company.state ?? "",
                postalCode: company.postalCode ?? "",
                ownerId: company.ownerId,
              }}
              onSuccess={() => {
                setEditing(false);
                router.refresh();
              }}
            />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Company profile</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Domain</dt>
                <dd className="mt-1 text-slate-900">{company.domain ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Website</dt>
                <dd className="mt-1 text-slate-900">{company.website ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Phone</dt>
                <dd className="mt-1 text-slate-900">{company.phone ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Location</dt>
                <dd className="mt-1 text-slate-900">
                  {[company.city, company.state, company.postalCode].filter(Boolean).join(", ") || "—"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Address</dt>
                <dd className="mt-1 text-slate-900">{company.address ?? "—"}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${company.name}?`}
        description="This company will be soft-deleted while preserving related audit history."
        confirmLabel="Delete company"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
