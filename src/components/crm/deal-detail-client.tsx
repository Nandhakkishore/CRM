"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Trash2 } from "lucide-react";
import type { StageKey } from "@prisma/client";
import { STAGE_BADGE_VARIANTS, STAGE_LABELS, STAGE_ORDER } from "@/lib/crm-constants";
import { formatDateIST, formatDateTimeIST } from "@/lib/format";
import { DealForm } from "@/components/crm/deal-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface DealDetailData {
  id: string;
  title: string;
  valueRupees: string;
  valueFormatted: string;
  stageKey: StageKey;
  stageName: string;
  expectedCloseDate: string | null;
  closedAt: string | null;
  lostReason: string | null;
  companyId: string | null;
  companyName: string | null;
  contactId: string | null;
  contactName: string | null;
  sourceLeadId: string | null;
  ownerId: string;
  ownerName: string;
  updatedAt: string;
}

export function DealDetailClient({
  deal,
  companies,
  contacts,
  canEdit,
  canDelete,
  canAssignOthers,
  owners,
}: {
  deal: DealDetailData;
  companies: Array<{ id: string; name: string }>;
  contacts: Array<{ id: string; fullName: string }>;
  canEdit: boolean;
  canDelete: boolean;
  canAssignOthers: boolean;
  owners: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const [editing, setEditing] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [moving, setMoving] = React.useState(false);
  const [lostOpen, setLostOpen] = React.useState(false);
  const [lostReason, setLostReason] = React.useState(deal.lostReason ?? "");

  async function moveStage(target: StageKey, reason?: string) {
    if (target === deal.stageKey) return;
    setMoving(true);
    try {
      const res = await fetch(`/api/deals/${deal.id}/stage`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stageKey: target,
          ...(target === "LOST" ? { lostReason: reason } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to update stage.");
        return;
      }
      toast.success(`Stage updated to ${STAGE_LABELS[target]}.`);
      setLostOpen(false);
      router.refresh();
    } catch {
      toast.error("Network error while changing stage.");
    } finally {
      setMoving(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      const res = await fetch(`/api/deals/${deal.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to delete deal.");
        return;
      }
      toast.success("Deal deleted.");
      router.push("/pipeline");
      router.refresh();
    } catch {
      toast.error("Network error while deleting deal.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{deal.title}</h1>
            <Badge variant={STAGE_BADGE_VARIANTS[deal.stageKey]}>{deal.stageName}</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            <span className="font-semibold text-slate-900">{deal.valueFormatted}</span> &middot; Owner:{" "}
            {deal.ownerName} &middot; Updated {formatDateTimeIST(deal.updatedAt)}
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

      {/* Stage Stepper (accessible non-drag stage switching) */}
      {canEdit ? (
        <Card>
          <CardContent className="p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Pipeline stage
            </p>
            <div className="flex flex-wrap gap-2">
              {STAGE_ORDER.map((stage) => {
                const isCurrent = stage === deal.stageKey;
                return (
                  <Button
                    key={stage}
                    size="sm"
                    variant={isCurrent ? "default" : "outline"}
                    disabled={moving || isCurrent}
                    onClick={() => {
                      if (stage === "LOST") {
                        setLostOpen(true);
                      } else {
                        void moveStage(stage);
                      }
                    }}
                  >
                    {STAGE_LABELS[stage]}
                  </Button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {editing ? (
        <Card>
          <CardHeader>
            <CardTitle>Edit deal</CardTitle>
          </CardHeader>
          <CardContent>
            <DealForm
              mode="edit"
              dealId={deal.id}
              companies={companies}
              contacts={contacts}
              canAssignOthers={canAssignOthers}
              owners={owners}
              initialValues={{
                title: deal.title,
                valueRupees: deal.valueRupees,
                stageKey: deal.stageKey,
                expectedCloseDate: deal.expectedCloseDate ?? "",
                lostReason: deal.lostReason ?? "",
                companyId: deal.companyId ?? "",
                contactId: deal.contactId ?? "",
                ownerId: deal.ownerId,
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
            <CardTitle className="text-base">Deal details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Value</dt>
                <dd className="mt-1 font-semibold text-slate-900">{deal.valueFormatted}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Expected close
                </dt>
                <dd className="mt-1 text-slate-900">
                  {deal.expectedCloseDate
                    ? formatDateIST(`${deal.expectedCloseDate}T00:00:00Z`)
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Company</dt>
                <dd className="mt-1 text-slate-900">
                  {deal.companyId && deal.companyName ? (
                    <Link
                      href={`/companies/${deal.companyId}`}
                      className="text-[#14635c] hover:underline font-medium"
                    >
                      {deal.companyName}
                    </Link>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Contact</dt>
                <dd className="mt-1 text-slate-900">
                  {deal.contactId && deal.contactName ? (
                    <Link
                      href={`/contacts/${deal.contactId}`}
                      className="text-[#14635c] hover:underline font-medium"
                    >
                      {deal.contactName}
                    </Link>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              {deal.sourceLeadId ? (
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Converted from
                  </dt>
                  <dd className="mt-1">
                    <Link
                      href={`/leads/${deal.sourceLeadId}`}
                      className="text-[#14635c] hover:underline font-medium"
                    >
                      View source lead
                    </Link>
                  </dd>
                </div>
              ) : null}
              {deal.stageKey === "LOST" && deal.lostReason ? (
                <div className="sm:col-span-2 lg:col-span-3">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-red-700">
                    Lost reason
                  </dt>
                  <dd className="mt-1 text-slate-900">{deal.lostReason}</dd>
                </div>
              ) : null}
            </dl>
          </CardContent>
        </Card>
      )}

      <Dialog open={lostOpen} onOpenChange={setLostOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark deal as Lost</DialogTitle>
            <DialogDescription>Provide a reason for losing this opportunity.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void moveStage("LOST", lostReason.trim());
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="detail-lost-reason">Lost reason</Label>
              <Textarea
                id="detail-lost-reason"
                value={lostReason}
                onChange={(e) => setLostReason(e.target.value)}
                required
                minLength={2}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setLostOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={moving}>
                Mark as Lost
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${deal.title}?`}
        description="This deal will be soft-deleted and removed from the pipeline."
        confirmLabel="Delete deal"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
