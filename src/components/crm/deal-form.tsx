"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { STAGE_LABELS, STAGE_ORDER } from "@/lib/crm-constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function DealForm({
  mode,
  dealId,
  initialValues,
  companies,
  contacts,
  canAssignOthers,
  owners,
  onSuccess,
}: {
  mode: "create" | "edit";
  dealId?: string;
  initialValues?: {
    title: string;
    valueRupees: string;
    stageKey: string;
    expectedCloseDate: string;
    lostReason: string;
    companyId: string;
    contactId: string;
    ownerId: string;
  };
  companies: Array<{ id: string; name: string }>;
  contacts: Array<{ id: string; fullName: string }>;
  canAssignOthers: boolean;
  owners: Array<{ id: string; name: string }>;
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = React.useState(initialValues?.title ?? "");
  const [valueRupees, setValueRupees] = React.useState(initialValues?.valueRupees ?? "");
  const [stageKey, setStageKey] = React.useState(initialValues?.stageKey ?? "NEW");
  const [expectedCloseDate, setExpectedCloseDate] = React.useState(
    initialValues?.expectedCloseDate ?? "",
  );
  const [lostReason, setLostReason] = React.useState(initialValues?.lostReason ?? "");
  const [companyId, setCompanyId] = React.useState(initialValues?.companyId ?? "");
  const [contactId, setContactId] = React.useState(initialValues?.contactId ?? "");
  const [ownerId, setOwnerId] = React.useState(initialValues?.ownerId ?? "");

  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setSaving(true);

    const payload: Record<string, unknown> = {
      title,
      valueRupees,
      ...(mode === "create" ? { stageKey } : {}),
      expectedCloseDate:
        mode === "edit" ? (expectedCloseDate || null) : (expectedCloseDate || undefined),
      ...(stageKey === "LOST"
        ? { lostReason: lostReason.trim() || undefined }
        : mode === "edit"
          ? { lostReason: lostReason.trim() || null }
          : {}),
      companyId: mode === "edit" ? (companyId || null) : (companyId || undefined),
      contactId: mode === "edit" ? (contactId || null) : (contactId || undefined),
      ...(canAssignOthers && ownerId ? { ownerId } : {}),
    };

    try {
      const res = await fetch(
        mode === "create" ? "/api/deals" : `/api/deals/${dealId}`,
        {
          method: mode === "create" ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Could not save deal.");
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        return;
      }
      toast.success(mode === "create" ? "Deal created." : "Deal updated.");
      if (onSuccess) {
        onSuccess();
      } else if (mode === "create" && data.deal?.id) {
        router.push(`/deals/${data.deal.id}`);
      } else {
        router.refresh();
      }
    } catch {
      setFormError("Network error. Your input is preserved — please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {formError ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-900">
          {formError}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="deal-title">
            Deal title <span className="text-red-700">*</span>
          </Label>
          <Input
            id="deal-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            aria-invalid={Boolean(fieldErrors.title?.length)}
          />
          {fieldErrors.title?.[0] ? <p className="text-xs text-red-700">{fieldErrors.title[0]}</p> : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="deal-value">
            Value in INR <span className="text-red-700">*</span>
          </Label>
          <Input
            id="deal-value"
            type="text"
            inputMode="decimal"
            value={valueRupees}
            onChange={(e) => setValueRupees(e.target.value)}
            placeholder="e.g. 250000"
            required
            aria-invalid={Boolean(fieldErrors.valueRupees?.length)}
          />
          {fieldErrors.valueRupees?.[0] ? (
            <p className="text-xs text-red-700">{fieldErrors.valueRupees[0]}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="deal-close-date">Expected close date</Label>
          <Input
            id="deal-close-date"
            type="date"
            value={expectedCloseDate}
            onChange={(e) => setExpectedCloseDate(e.target.value)}
          />
        </div>

        {mode === "create" ? (
          <div className="space-y-1.5">
            <Label htmlFor="deal-stage">Stage</Label>
            <select
              id="deal-stage"
              value={stageKey}
              onChange={(e) => setStageKey(e.target.value)}
              className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1d6f67]"
            >
              {STAGE_ORDER.map((s) => (
                <option key={s} value={s}>
                  {STAGE_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="deal-company">Company</Label>
          <select
            id="deal-company"
            value={companyId}
            onChange={(e) => setCompanyId(e.target.value)}
            className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1d6f67]"
          >
            <option value="">No company</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="deal-contact">Contact</Label>
          <select
            id="deal-contact"
            value={contactId}
            onChange={(e) => setContactId(e.target.value)}
            className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1d6f67]"
          >
            <option value="">No contact</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.fullName}
              </option>
            ))}
          </select>
        </div>

        {canAssignOthers ? (
          <div className="space-y-1.5">
            <Label htmlFor="deal-owner">Owner</Label>
            <select
              id="deal-owner"
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
              className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1d6f67]"
            >
              <option value="">Assign to me</option>
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      {stageKey === "LOST" ? (
        <div className="space-y-1.5">
          <Label htmlFor="deal-lost-reason">
            Lost reason <span className="text-red-700">*</span>
          </Label>
          <Textarea
            id="deal-lost-reason"
            value={lostReason}
            onChange={(e) => setLostReason(e.target.value)}
            required
          />
          {fieldErrors.lostReason?.[0] ? (
            <p className="text-xs text-red-700">{fieldErrors.lostReason[0]}</p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : mode === "create" ? "Create deal" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
