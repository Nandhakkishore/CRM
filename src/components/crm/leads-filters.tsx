"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { LEAD_SOURCE_OPTIONS, LEAD_STATUS_OPTIONS } from "@/lib/crm-constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LeadsFilters({
  initialQ,
  initialStatus,
  initialSource,
  initialOwner,
  initialSort,
  initialDir,
  owners,
  showOwnerFilter,
}: {
  initialQ: string;
  initialStatus: string;
  initialSource: string;
  initialOwner: string;
  initialSort: string;
  initialDir: string;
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
        status: initialStatus,
        source: initialSource,
        owner: initialOwner,
        sort: initialSort,
        dir: initialDir,
        ...overrides,
      };
      for (const [k, v] of Object.entries(merged)) {
        if (!v) continue;
        if (k === "sort" && v === "createdAt") continue;
        if (k === "dir" && v === "desc") continue;
        next.set(k, v);
      }
      const qs = next.toString();
      router.push(qs ? `/leads?${qs}` : "/leads");
    },
    [q, initialStatus, initialSource, initialOwner, initialSort, initialDir, router],
  );

  React.useEffect(() => {
    if (q === initialQ) return;
    const timer = setTimeout(() => {
      pushParams({ q: q.trim() });
    }, 300);
    return () => clearTimeout(timer);
  }, [q, initialQ, pushParams]);

  const hasFilters = Boolean(initialQ || initialStatus || initialSource || initialOwner);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative sm:col-span-2 lg:col-span-2">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, company, email, phone…"
            aria-label="Search leads"
            className="pl-9"
          />
        </div>

        <div>
          <label htmlFor="leads-status-filter" className="sr-only">
            Filter by status
          </label>
          <select
            id="leads-status-filter"
            value={initialStatus}
            onChange={(e) => pushParams({ status: e.target.value })}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1d6f67]"
          >
            <option value="">All statuses</option>
            {LEAD_STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="leads-source-filter" className="sr-only">
            Filter by source
          </label>
          <select
            id="leads-source-filter"
            value={initialSource}
            onChange={(e) => pushParams({ source: e.target.value })}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1d6f67]"
          >
            <option value="">All sources</option>
            {LEAD_SOURCE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        {showOwnerFilter ? (
          <div>
            <label htmlFor="leads-owner-filter" className="sr-only">
              Filter by owner
            </label>
            <select
              id="leads-owner-filter"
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
        ) : (
          <div>
            <label htmlFor="leads-sort-filter" className="sr-only">
              Sort leads
            </label>
            <select
              id="leads-sort-filter"
              value={`${initialSort}:${initialDir}`}
              onChange={(e) => {
                const [sort = "createdAt", dir = "desc"] = e.target.value.split(":");
                pushParams({ sort, dir });
              }}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1d6f67]"
            >
              <option value="createdAt:desc">Newest first</option>
              <option value="createdAt:asc">Oldest first</option>
              <option value="fullName:asc">Name A–Z</option>
              <option value="status:asc">Status</option>
            </select>
          </div>
        )}
      </div>

      {hasFilters ? (
        <div className="flex items-center justify-end">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setQ("");
              router.push("/leads");
            }}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Clear filters
          </Button>
        </div>
      ) : null}
    </div>
  );
}
