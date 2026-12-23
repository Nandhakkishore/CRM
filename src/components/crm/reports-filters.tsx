"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ReportsFilters({
  initialDateFrom,
  initialDateTo,
  initialOwner,
  owners,
  showOwnerFilter,
}: {
  initialDateFrom: string;
  initialDateTo: string;
  initialOwner: string;
  owners: Array<{ id: string; name: string }>;
  showOwnerFilter: boolean;
}) {
  const router = useRouter();
  const [dateFrom, setDateFrom] = React.useState(initialDateFrom);
  const [dateTo, setDateTo] = React.useState(initialDateTo);
  const [owner, setOwner] = React.useState(initialOwner);

  function handleApply(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    if (owner) params.set("owner", owner);
    const qs = params.toString();
    router.push(qs ? `/reports?${qs}` : "/reports");
  }

  return (
    <form
      onSubmit={handleApply}
      className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 items-end"
    >
      <div className="space-y-1">
        <Label htmlFor="report-from" className="text-xs">From date</Label>
        <Input
          id="report-from"
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="report-to" className="text-xs">To date</Label>
        <Input
          id="report-to"
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
        />
      </div>
      {showOwnerFilter ? (
        <div className="space-y-1">
          <Label htmlFor="report-owner" className="text-xs">Owner</Label>
          <select
            id="report-owner"
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
            className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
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
      <div className="flex gap-2">
        <Button type="submit" className="flex-1">Apply</Button>
        {initialDateFrom || initialDateTo || initialOwner ? (
          <Button
            variant="outline"
            onClick={() => {
              setDateFrom("");
              setDateTo("");
              setOwner("");
              router.push("/reports");
            }}
            aria-label="Clear report filters"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        ) : null}
      </div>
    </form>
  );
}
