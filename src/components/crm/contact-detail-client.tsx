"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Trash2 } from "lucide-react";
import { ContactForm } from "@/components/crm/contact-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { formatDateTimeIST } from "@/lib/format";

export interface ContactDetailData {
  id: string;
  firstName: string;
  lastName: string | null;
  fullName: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  companyId: string | null;
  companyName: string | null;
  ownerId: string;
  ownerName: string;
  updatedAt: string;
}

export function ContactDetailClient({
  contact,
  companies,
  canEdit,
  canDelete,
  canAssignOthers,
  owners,
}: {
  contact: ContactDetailData;
  companies: Array<{ id: string; name: string }>;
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
      const res = await fetch(`/api/contacts/${contact.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to delete contact.");
        return;
      }
      toast.success("Contact deleted.");
      router.push("/contacts");
      router.refresh();
    } catch {
      toast.error("Network error while deleting contact.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{contact.fullName}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {contact.jobTitle ? `${contact.jobTitle} · ` : ""}Owner: {contact.ownerName} &middot; Updated{" "}
            {formatDateTimeIST(contact.updatedAt)}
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
            <CardTitle>Edit contact</CardTitle>
          </CardHeader>
          <CardContent>
            <ContactForm
              mode="edit"
              contactId={contact.id}
              companies={companies}
              canAssignOthers={canAssignOthers}
              owners={owners}
              initialValues={{
                firstName: contact.firstName,
                lastName: contact.lastName ?? "",
                email: contact.email ?? "",
                phone: contact.phone ?? "",
                jobTitle: contact.jobTitle ?? "",
                companyId: contact.companyId ?? "",
                ownerId: contact.ownerId,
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
            <CardTitle className="text-base">Contact details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Email</dt>
                <dd className="mt-1 text-slate-900">{contact.email ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Phone</dt>
                <dd className="mt-1 text-slate-900">{contact.phone ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Company</dt>
                <dd className="mt-1 text-slate-900">
                  {contact.companyId && contact.companyName ? (
                    <Link
                      href={`/companies/${contact.companyId}`}
                      className="text-[#14635c] hover:underline font-medium"
                    >
                      {contact.companyName}
                    </Link>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${contact.fullName}?`}
        description="This contact will be soft-deleted while preserving related audit history."
        confirmLabel="Delete contact"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
