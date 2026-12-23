"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";

interface DuplicateResponse {
  accessibleMatches: Array<{
    id: string;
    entityType: "lead" | "contact";
    displayName: string;
    matchedOn: Array<"email" | "phone">;
  }>;
  hasHiddenEmailDuplicate: boolean;
  hasHiddenPhoneDuplicate: boolean;
}

export function DuplicateWarning({
  email,
  phone,
  excludeLeadId,
  excludeContactId,
}: {
  email: string;
  phone: string;
  excludeLeadId?: string;
  excludeContactId?: string;
}) {
  const [result, setResult] = React.useState<DuplicateResponse | null>(null);

  const trimmedEmail = email.trim();
  const trimmedPhone = phone.trim();
  const emailReady = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);
  const phoneReady = trimmedPhone.replace(/\D/g, "").length >= 7;

  React.useEffect(() => {
    if (!emailReady && !phoneReady) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/leads/check-duplicates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            email: emailReady ? trimmedEmail : undefined,
            phone: phoneReady ? trimmedPhone : undefined,
            excludeLeadId,
            excludeContactId,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as DuplicateResponse;
        setResult(data);
      } catch {
        // Ignore aborted or transient lookup errors
      }
    }, 350);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [trimmedEmail, trimmedPhone, emailReady, phoneReady, excludeLeadId, excludeContactId]);

  const activeResult = emailReady || phoneReady ? result : null;
  if (!activeResult) return null;
  const hasAny =
    activeResult.accessibleMatches.length > 0 ||
    activeResult.hasHiddenEmailDuplicate ||
    activeResult.hasHiddenPhoneDuplicate;
  if (!hasAny) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-3 text-sm text-amber-950"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
      <div className="space-y-1.5">
        <p className="font-medium">Possible duplicate detected</p>
        {activeResult.accessibleMatches.length > 0 ? (
          <ul className="list-disc pl-4 space-y-0.5 text-xs">
            {activeResult.accessibleMatches.map((m) => (
              <li key={`${m.entityType}-${m.id}`}>
                Existing {m.entityType}:{" "}
                <Link
                  href={m.entityType === "lead" ? `/leads/${m.id}` : `/contacts/${m.id}`}
                  className="font-semibold underline hover:text-amber-800"
                >
                  {m.displayName}
                </Link>{" "}
                (matched on {m.matchedOn.join(" & ")})
              </li>
            ))}
          </ul>
        ) : null}
        {activeResult.hasHiddenEmailDuplicate ? (
          <p className="text-xs">
            Another record in the CRM already uses this email address. You do not have access to view its details.
          </p>
        ) : null}
        {activeResult.hasHiddenPhoneDuplicate ? (
          <p className="text-xs">
            Another record in the CRM already uses this phone number. You do not have access to view its details.
          </p>
        ) : null}
      </div>
    </div>
  );
}
