"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRightLeft, Building2, Contact2, Kanban, Pencil, Trash2 } from "lucide-react";
import { LeadForm } from "@/components/crm/lead-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateTimeIST } from "@/lib/format";

export interface LeadDetailData {
  id: string;
  firstName: string;
  lastName: string | null;
  fullName: string;
  companyName: string | null;
  email: string | null;
  phone: string | null;
  source: string;
  sourceLabel: string;
  status: string;
  statusLabel: string;
  statusVariant: "info" | "warning" | "purple" | "secondary" | "success" | "destructive";
  notes: string | null;
  ownerId: string;
  ownerName: string;
  convertedAt: string | null;
  convertedCompanyId: string | null;
  convertedContactId: string | null;
  convertedDealId: string | null;
  createdAt: string;
  updatedAt: string;
}

export function LeadDetailClient({
  lead,
  canEdit,
  canDelete,
  canConvert,
  canAssignOthers,
  owners,
}: {
  lead: LeadDetailData;
  canEdit: boolean;
  canDelete: boolean;
  canConvert: boolean;
  canAssignOthers: boolean;
  owners: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const [editing, setEditing] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [convertOpen, setConvertOpen] = React.useState(false);

  const [dealTitle, setDealTitle] = React.useState(
    `${lead.companyName ?? lead.fullName} — Opportunity`,
  );
  const [dealValueRupees, setDealValueRupees] = React.useState("100000");
  const [companyName, setCompanyName] = React.useState(lead.companyName ?? "");
  const [expectedCloseDate, setExpectedCloseDate] = React.useState("");
  const [converting, setConverting] = React.useState(false);
  const [convertError, setConvertError] = React.useState<string | null>(null);

  const isConverted = lead.status === "CONVERTED";

  async function handleDelete() {
    setDeleting(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to delete lead.");
        return;
      }
      toast.success("Lead deleted.");
      router.push("/leads");
      router.refresh();
    } catch {
      toast.error("Network error while deleting lead.");
    } finally {
      setDeleting(false);
    }
  }

  async function handleConvert(e: React.FormEvent) {
    e.preventDefault();
    setConvertError(null);
    setConverting(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dealTitle,
          dealValueRupees,
          companyName: companyName.trim() || undefined,
          expectedCloseDate: expectedCloseDate.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setConvertError(data.error ?? "Conversion failed.");
        return;
      }
      toast.success("Lead converted to Company, Contact, and Deal.");
      setConvertOpen(false);
      router.refresh();
    } catch {
      setConvertError("Network error. Nothing was partially created — please try again.");
    } finally {
      setConverting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {lead.fullName}
            </h1>
            <Badge variant={lead.statusVariant}>{lead.statusLabel}</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {lead.companyName ? `${lead.companyName} · ` : ""}Owner: {lead.ownerName} &middot; Created{" "}
            {formatDateTimeIST(lead.createdAt)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canConvert && !isConverted ? (
            <Button onClick={() => setConvertOpen(true)}>
              <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
              Convert Lead
            </Button>
          ) : null}
          {canEdit && !isConverted ? (
            <Button variant="outline" onClick={() => setEditing((prev) => !prev)}>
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

      {isConverted ? (
        <Card className="border-green-200 bg-green-50/70">
          <CardHeader className="pb-3">
            <CardTitle className="text-base text-green-950">Lead converted</CardTitle>
            <CardDescription className="text-green-900/80">
              Converted on {formatDateTimeIST(lead.convertedAt)}. Existing history has been linked forward.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {lead.convertedCompanyId ? (
              <Button variant="outline" size="sm" asChild>
                <Link href={`/companies/${lead.convertedCompanyId}`}>
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                  View Company
                </Link>
              </Button>
            ) : null}
            {lead.convertedContactId ? (
              <Button variant="outline" size="sm" asChild>
                <Link href={`/contacts/${lead.convertedContactId}`}>
                  <Contact2 className="h-4 w-4" aria-hidden="true" />
                  View Contact
                </Link>
              </Button>
            ) : null}
            {lead.convertedDealId ? (
              <Button size="sm" asChild>
                <Link href={`/deals/${lead.convertedDealId}`}>
                  <Kanban className="h-4 w-4" aria-hidden="true" />
                  Open Deal
                </Link>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {editing ? (
        <Card>
          <CardHeader>
            <CardTitle>Edit lead</CardTitle>
          </CardHeader>
          <CardContent>
            <LeadForm
              mode="edit"
              leadId={lead.id}
              canAssignOthers={canAssignOthers}
              owners={owners}
              initialValues={{
                firstName: lead.firstName,
                lastName: lead.lastName ?? "",
                companyName: lead.companyName ?? "",
                email: lead.email ?? "",
                phone: lead.phone ?? "",
                source: lead.source,
                status: lead.status,
                notes: lead.notes ?? "",
                ownerId: lead.ownerId,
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
            <CardTitle>Lead details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Email</dt>
                <dd className="mt-1 text-slate-900">{lead.email ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Phone</dt>
                <dd className="mt-1 text-slate-900">{lead.phone ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Company</dt>
                <dd className="mt-1 text-slate-900">{lead.companyName ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Source</dt>
                <dd className="mt-1 text-slate-900">{lead.sourceLabel}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Owner</dt>
                <dd className="mt-1 text-slate-900">{lead.ownerName}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Last updated</dt>
                <dd className="mt-1 text-slate-900">{formatDateTimeIST(lead.updatedAt)}</dd>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Notes</dt>
                <dd className="mt-1 whitespace-pre-wrap text-slate-800">{lead.notes ?? "—"}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      )}

      {/* Convert Lead Modal */}
      <Dialog open={convertOpen} onOpenChange={setConvertOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Convert lead to opportunity</DialogTitle>
            <DialogDescription>
              Creates or reuses an accessible Company and Contact, creates a Deal in stage New, and carries existing history forward in one atomic transaction.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConvert} className="space-y-4">
            {convertError ? (
              <p
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
              >
                {convertError}
              </p>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="convert-company">Company name</Label>
              <Input
                id="convert-company"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder={`${lead.fullName} Account`}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="convert-deal-title">
                Deal title <span className="text-red-700">*</span>
              </Label>
              <Input
                id="convert-deal-title"
                value={dealTitle}
                onChange={(e) => setDealTitle(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="convert-deal-value">
                  Deal value in INR <span className="text-red-700">*</span>
                </Label>
                <Input
                  id="convert-deal-value"
                  type="text"
                  inputMode="decimal"
                  value={dealValueRupees}
                  onChange={(e) => setDealValueRupees(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="convert-close-date">Expected close date</Label>
                <Input
                  id="convert-close-date"
                  type="date"
                  value={expectedCloseDate}
                  onChange={(e) => setExpectedCloseDate(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConvertOpen(false)} disabled={converting}>
                Cancel
              </Button>
              <Button type="submit" disabled={converting}>
                {converting ? "Converting…" : "Convert lead"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${lead.fullName}?`}
        description="This lead will be soft-deleted and removed from active lists."
        confirmLabel="Delete lead"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
