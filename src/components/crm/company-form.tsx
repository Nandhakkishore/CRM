"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function CompanyForm({
  mode,
  companyId,
  initialValues,
  canAssignOthers,
  owners,
  onSuccess,
}: {
  mode: "create" | "edit";
  companyId?: string;
  initialValues?: {
    name: string;
    domain: string;
    industry: string;
    website: string;
    phone: string;
    address: string;
    city: string;
    state: string;
    postalCode: string;
    ownerId: string;
  };
  canAssignOthers: boolean;
  owners: Array<{ id: string; name: string }>;
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const [name, setName] = React.useState(initialValues?.name ?? "");
  const [domain, setDomain] = React.useState(initialValues?.domain ?? "");
  const [industry, setIndustry] = React.useState(initialValues?.industry ?? "");
  const [website, setWebsite] = React.useState(initialValues?.website ?? "");
  const [phone, setPhone] = React.useState(initialValues?.phone ?? "");
  const [address, setAddress] = React.useState(initialValues?.address ?? "");
  const [city, setCity] = React.useState(initialValues?.city ?? "");
  const [stateVal, setStateVal] = React.useState(initialValues?.state ?? "");
  const [postalCode, setPostalCode] = React.useState(initialValues?.postalCode ?? "");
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
      name,
      domain: opt(domain),
      industry: opt(industry),
      website: opt(website),
      phone: opt(phone),
      address: opt(address),
      city: opt(city),
      state: opt(stateVal),
      postalCode: opt(postalCode),
      ...(canAssignOthers && ownerId ? { ownerId } : {}),
    };

    try {
      const res = await fetch(
        mode === "create" ? "/api/companies" : `/api/companies/${companyId}`,
        {
          method: mode === "create" ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Could not save company.");
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        return;
      }

      toast.success(mode === "create" ? "Company created." : "Company updated.");
      if (onSuccess) {
        onSuccess();
      } else if (mode === "create" && data.company?.id) {
        router.push(`/companies/${data.company.id}`);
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
          <Label htmlFor="company-name">
            Company name <span className="text-red-700">*</span>
          </Label>
          <Input
            id="company-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            aria-invalid={Boolean(fieldErrors.name?.length)}
          />
          {fieldErrors.name?.[0] ? (
            <p className="text-xs text-red-700">{fieldErrors.name[0]}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="company-industry">Industry</Label>
          <Input id="company-industry" value={industry} onChange={(e) => setIndustry(e.target.value)} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="company-domain">Domain</Label>
          <Input
            id="company-domain"
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            placeholder="acme.in"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="company-website">Website</Label>
          <Input
            id="company-website"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            placeholder="https://acme.in"
            aria-invalid={Boolean(fieldErrors.website?.length)}
          />
          {fieldErrors.website?.[0] ? (
            <p className="text-xs text-red-700">{fieldErrors.website[0]}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="company-phone">Phone</Label>
          <Input
            id="company-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={Boolean(fieldErrors.phone?.length)}
          />
          {fieldErrors.phone?.[0] ? (
            <p className="text-xs text-red-700">{fieldErrors.phone[0]}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="company-city">City</Label>
          <Input id="company-city" value={city} onChange={(e) => setCity(e.target.value)} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="company-state">State</Label>
          <Input id="company-state" value={stateVal} onChange={(e) => setStateVal(e.target.value)} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="company-postal">Postal code</Label>
          <Input
            id="company-postal"
            value={postalCode}
            onChange={(e) => setPostalCode(e.target.value)}
          />
        </div>

        {canAssignOthers ? (
          <div className="space-y-1.5">
            <Label htmlFor="company-owner">Owner</Label>
            <select
              id="company-owner"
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
        <Label htmlFor="company-address">Address</Label>
        <Textarea
          id="company-address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : mode === "create" ? "Create company" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
