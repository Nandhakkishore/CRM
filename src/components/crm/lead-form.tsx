"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LEAD_SOURCE_OPTIONS, LEAD_STATUS_OPTIONS } from "@/lib/crm-constants";
import { DuplicateWarning } from "@/components/crm/duplicate-warning";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const NON_CONVERTED_STATUSES = LEAD_STATUS_OPTIONS.filter((s) => s.value !== "CONVERTED");

export function LeadForm({
  mode,
  leadId,
  initialValues,
  canAssignOthers,
  owners,
  onSuccess,
}: {
  mode: "create" | "edit";
  leadId?: string;
  initialValues?: {
    firstName: string;
    lastName: string;
    companyName: string;
    email: string;
    phone: string;
    source: string;
    status: string;
    notes: string;
    ownerId: string;
  };
  canAssignOthers: boolean;
  owners: Array<{ id: string; name: string }>;
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const [firstName, setFirstName] = React.useState(initialValues?.firstName ?? "");
  const [lastName, setLastName] = React.useState(initialValues?.lastName ?? "");
  const [companyName, setCompanyName] = React.useState(initialValues?.companyName ?? "");
  const [email, setEmail] = React.useState(initialValues?.email ?? "");
  const [phone, setPhone] = React.useState(initialValues?.phone ?? "");
  const [source, setSource] = React.useState(initialValues?.source ?? "WEBSITE");
  const [status, setStatus] = React.useState(initialValues?.status ?? "NEW");
  const [notes, setNotes] = React.useState(initialValues?.notes ?? "");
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
      firstName,
      lastName: mode === "edit" ? (lastName.trim() || null) : (lastName.trim() || undefined),
      companyName: mode === "edit" ? (companyName.trim() || null) : (companyName.trim() || undefined),
      email: mode === "edit" ? (email.trim() || null) : (email.trim() || undefined),
      phone: mode === "edit" ? (phone.trim() || null) : (phone.trim() || undefined),
      source,
      status,
      notes: mode === "edit" ? (notes.trim() || null) : (notes.trim() || undefined),
      ...(canAssignOthers && ownerId ? { ownerId } : {}),
    };

    try {
      const res = await fetch(
        mode === "create" ? "/api/leads" : `/api/leads/${leadId}`,
        {
          method: mode === "create" ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Could not save lead.");
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        return;
      }

      toast.success(mode === "create" ? "Lead created." : "Lead updated.");
      if (onSuccess) {
        onSuccess();
      } else if (mode === "create" && data.lead?.id) {
        router.push(`/leads/${data.lead.id}`);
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
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-900"
        >
          {formError}
        </div>
      ) : null}

      <DuplicateWarning email={email} phone={phone} excludeLeadId={leadId} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="lead-first-name">
            First name <span className="text-red-700">*</span>
          </Label>
          <Input
            id="lead-first-name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            required
            aria-invalid={Boolean(fieldErrors.firstName?.length)}
          />
          {fieldErrors.firstName?.[0] ? (
            <p className="text-xs text-red-700">{fieldErrors.firstName[0]}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lead-last-name">Last name</Label>
          <Input
            id="lead-last-name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lead-company">Company</Label>
          <Input
            id="lead-company"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="e.g. Acme India Pvt Ltd"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lead-email">Email</Label>
          <Input
            id="lead-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(fieldErrors.email?.length)}
          />
          {fieldErrors.email?.[0] ? (
            <p className="text-xs text-red-700">{fieldErrors.email[0]}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lead-phone">Phone</Label>
          <Input
            id="lead-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
            aria-invalid={Boolean(fieldErrors.phone?.length)}
          />
          {fieldErrors.phone?.[0] ? (
            <p className="text-xs text-red-700">{fieldErrors.phone[0]}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lead-source">Source</Label>
          <select
            id="lead-source"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1d6f67]"
          >
            {LEAD_SOURCE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lead-status">Status</Label>
          <select
            id="lead-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1d6f67]"
          >
            {NON_CONVERTED_STATUSES.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        {canAssignOthers ? (
          <div className="space-y-1.5">
            <Label htmlFor="lead-owner">Owner</Label>
            <select
              id="lead-owner"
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

      <div className="space-y-1.5">
        <Label htmlFor="lead-notes">Notes</Label>
        <Textarea
          id="lead-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Context, requirements, or next steps…"
        />
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : mode === "create" ? "Create lead" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
