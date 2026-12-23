"use client";

import * as React from "react";
import Link from "next/link";
import { Building2, Contact2, Kanban, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

interface SearchResults {
  leads: Array<{ id: string; fullName: string; companyName: string | null; status: string }>;
  companies: Array<{ id: string; name: string; city: string | null; industry: string | null }>;
  contacts: Array<{ id: string; fullName: string; email: string | null; companyName: string | null }>;
  deals: Array<{ id: string; title: string; valueFormatted: string; stageName: string }>;
}

export function GlobalSearch() {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [results, setResults] = React.useState<SearchResults | null>(null);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as SearchResults;
        setResults(data);
      } catch {
        // Ignore aborted searches
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [open, query]);

  const activeResults = query.trim().length >= 2 ? results : null;
  const totalResults =
    (activeResults?.leads.length ?? 0) +
    (activeResults?.companies.length ?? 0) +
    (activeResults?.contacts.length ?? 0) +
    (activeResults?.deals.length ?? 0);

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="gap-2 text-slate-600"
        onClick={() => setOpen(true)}
        aria-label="Global search"
      >
        <Search className="h-4 w-4" aria-hidden="true" />
        <span className="hidden md:inline">Search…</span>
        <kbd className="hidden lg:inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
          Ctrl+K
        </kbd>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl p-0 overflow-hidden gap-0">
          <DialogHeader className="sr-only">
            <DialogTitle>Global search</DialogTitle>
            <DialogDescription>
              Search accessible leads, companies, contacts, and deals.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3 pr-12">
            <Search className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => {
                const next = e.target.value;
                setQuery(next);
                if (next.trim().length < 2) {
                  setResults(null);
                  setLoading(false);
                }
              }}
              placeholder="Search leads, companies, contacts, or deals…"
              aria-label="Search query"
              className="border-0 shadow-none focus-visible:outline-none px-0 h-8"
            />
          </div>

          <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
            {query.trim().length < 2 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                Type at least 2 characters to search records you have access to.
              </p>
            ) : loading ? (
              <p className="py-6 text-center text-sm text-slate-500">Searching…</p>
            ) : totalResults === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No matching records found for &ldquo;{query.trim()}&rdquo;.
              </p>
            ) : (
              <>
                {activeResults && activeResults.leads.length > 0 ? (
                  <div>
                    <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Leads
                    </p>
                    <ul className="space-y-0.5">
                      {activeResults.leads.map((l) => (
                        <li key={l.id}>
                          <Link
                            href={`/leads/${l.id}`}
                            onClick={() => setOpen(false)}
                            className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-slate-100"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <Users className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                              <span className="truncate font-medium text-slate-900">
                                {l.fullName}
                              </span>
                              {l.companyName ? (
                                <span className="truncate text-xs text-slate-500">
                                  &middot; {l.companyName}
                                </span>
                              ) : null}
                            </span>
                            <span className="text-xs text-slate-500 shrink-0">{l.status}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {activeResults && activeResults.companies.length > 0 ? (
                  <div>
                    <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Companies
                    </p>
                    <ul className="space-y-0.5">
                      {activeResults.companies.map((c) => (
                        <li key={c.id}>
                          <Link
                            href={`/companies/${c.id}`}
                            onClick={() => setOpen(false)}
                            className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-slate-100"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <Building2 className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                              <span className="truncate font-medium text-slate-900">{c.name}</span>
                            </span>
                            <span className="text-xs text-slate-500 shrink-0">
                              {c.city ?? c.industry ?? ""}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {activeResults && activeResults.contacts.length > 0 ? (
                  <div>
                    <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Contacts
                    </p>
                    <ul className="space-y-0.5">
                      {activeResults.contacts.map((c) => (
                        <li key={c.id}>
                          <Link
                            href={`/contacts/${c.id}`}
                            onClick={() => setOpen(false)}
                            className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-slate-100"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <Contact2 className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                              <span className="truncate font-medium text-slate-900">
                                {c.fullName}
                              </span>
                            </span>
                            <span className="truncate text-xs text-slate-500">
                              {c.companyName ?? c.email ?? ""}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {activeResults && activeResults.deals.length > 0 ? (
                  <div>
                    <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Deals
                    </p>
                    <ul className="space-y-0.5">
                      {activeResults.deals.map((d) => (
                        <li key={d.id}>
                          <Link
                            href={`/deals/${d.id}`}
                            onClick={() => setOpen(false)}
                            className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-slate-100"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <Kanban className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                              <span className="truncate font-medium text-slate-900">{d.title}</span>
                            </span>
                            <span className="text-xs text-slate-600 shrink-0">
                              {d.valueFormatted} &middot; {d.stageName}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
