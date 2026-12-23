"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function SimpleSearchBar({
  basePath,
  placeholder,
  initialQ,
  initialOwner,
  owners,
  showOwnerFilter,
}: {
  basePath: string;
  placeholder: string;
  initialQ: string;
  initialOwner: string;
  owners: Array<{ id: string; name: string }>;
  showOwnerFilter: boolean;
}) {
  const router = useRouter();
  const [q, setQ] = React.useState(initialQ);

  const pushParams = React.useCallback(
    (overrides: Record<string, string>) => {
      const next = new URLSearchParams();
      const merged: Record<string, string> = {
        q,
        owner: initialOwner,
        ...overrides,
      };
      for (const [k, v] of Object.entries(merged)) {
        if (v) next.set(k, v);
      }
      const qs = next.toString();
      router.push(qs ? `${basePath}?${qs}` : basePath);
    },
    [q, initialOwner, basePath, router],
  );

  React.useEffect(() => {
    if (q === initialQ) return;
    const timer = setTimeout(() => {
      pushParams({ q: q.trim() });
    }, 300);
    return () => clearTimeout(timer);
  }, [q, initialQ, pushParams]);

  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="relative flex-1">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="pl-9"
        />
      </div>
      {showOwnerFilter ? (
        <div className="sm:w-52">
          <label htmlFor={`${basePath}-owner`} className="sr-only">
            Filter by owner
          </label>
          <select
            id={`${basePath}-owner`}
            value={initialOwner}
            onChange={(e) => pushParams({ owner: e.target.value })}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1d6f67]"
          >
            <option value="">All owners</option>
            {owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {initialQ || initialOwner ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setQ("");
            router.push(basePath);
          }}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          Clear
        </Button>
      ) : null}
    </div>
  );
}
