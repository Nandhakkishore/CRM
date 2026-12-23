"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DuplicateWarning } from "@/components/crm/duplicate-warning";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ContactForm({
  mode,
  contactId,
  initialValues,
  companies,
  canAssignOthers,
  owners,
  onSuccess,
}: {
  mode: "create" | "edit";
  contactId?: string;
  initialValues?: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    jobTitle: string;
    companyId: string;
    ownerId: string;
  };
  companies: Array<{ id: string; name: string }>;
  canAssignOthers: boolean;
  owners: Array<{ id: string; name: string }>;
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const [firstName, setFirstName] = React.useState(initialValues?.firstName ?? "");
  const [lastName, setLastName] = React.useState(initialValues?.lastName ?? "");
  const [email, setEmail] = React.useState(initialValues?.email ?? "");
  const [phone, setPhone] = React.useState(initialValues?.phone ?? "");
  const [jobTitle, setJobTitle] = React.useState(initialValues?.jobTitle ?? "");
  const [companyId, setCompanyId] = React.useState(initialValues?.companyId ?? "");
  const [ownerId, setOwnerId] = React.useState(initialValues?.ownerId ?? "");

  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setSaving(true);

    const opt = (v: string) =>
      mode === "edit" ? (v.trim() || null) : (v.trim() || undefined);

    const payload: Record<string, unknown> = {
      firstName,
      lastName: opt(lastName),
      email: opt(email),
      phone: opt(phone),
      jobTitle: opt(jobTitle),
      companyId: mode === "edit" ? (companyId || null) : (companyId || undefined),
      ...(canAssignOthers && ownerId ? { ownerId } : {}),
    };

    try {
      const res = await fetch(
        mode === "create" ? "/api/contacts" : `/api/contacts/${contactId}`,
        {
          method: mode === "create" ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Could not save contact.");
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        return;
      }

      toast.success(mode === "create" ? "Contact created." : "Contact updated.");
      if (onSuccess) {
        onSuccess();
      } else if (mode === "create" && data.contact?.id) {
        router.push(`/contacts/${data.contact.id}`);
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

      <DuplicateWarning email={email} phone={phone} excludeContactId={contactId} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="contact-first-name">
            First name <span className="text-red-700">*</span>
          </Label>
          <Input
            id="contact-first-name"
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
          <Label htmlFor="contact-last-name">Last name</Label>
          <Input id="contact-last-name" value={lastName} onChange={(e) => setLastName(e.target.value)} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="contact-email">Email</Label>
          <Input
            id="contact-email"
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
          <Label htmlFor="contact-phone">Phone</Label>
          <Input
            id="contact-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={Boolean(fieldErrors.phone?.length)}
          />
          {fieldErrors.phone?.[0] ? (
            <p className="text-xs text-red-700">{fieldErrors.phone[0]}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="contact-job-title">Job title</Label>
          <Input id="contact-job-title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="contact-company">Company</Label>
          <select
            id="contact-company"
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

        {canAssignOthers ? (
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="contact-owner">Owner</Label>
            <select
              id="contact-owner"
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

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : mode === "create" ? "Create contact" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
