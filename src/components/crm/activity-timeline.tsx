"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarClock, FileText, Phone, Plus, Users } from "lucide-react";
import { ACTIVITY_TYPE_OPTIONS, TASK_PRIORITY_OPTIONS } from "@/lib/crm-constants";
import { formatDateTimeIST } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface ActivityItem {
  id: string;
  type: "CALL" | "MEETING" | "NOTE";
  subject: string;
  body: string | null;
  occurredAt: string;
  followUpAt: string | null;
  ownerName: string;
}

const TYPE_ICON = {
  CALL: Phone,
  MEETING: Users,
  NOTE: FileText,
} as const;

export function ActivityTimeline({
  entityLinks,
  initialItems,
  initialTotal,
  canCreate,
}: {
  entityLinks: {
    leadId?: string;
    companyId?: string;
    contactId?: string;
    dealId?: string;
  };
  initialItems: ActivityItem[];
  initialTotal: number;
  canCreate: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = React.useState<ActivityItem[]>(initialItems);
  const [total, setTotal] = React.useState(initialTotal);
  const [page, setPage] = React.useState(1);
  const [loadingMore, setLoadingMore] = React.useState(false);

  const [open, setOpen] = React.useState(false);
  const [type, setType] = React.useState<"CALL" | "MEETING" | "NOTE">("CALL");
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [followUpAt, setFollowUpAt] = React.useState("");
  const [followUpTitle, setFollowUpTitle] = React.useState("");
  const [followUpPriority, setFollowUpPriority] = React.useState("MEDIUM");
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const hasMore = items.length < total;

  async function handleLoadMore() {
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const params = new URLSearchParams({ page: String(nextPage) });
      if (entityLinks.leadId) params.set("leadId", entityLinks.leadId);
      if (entityLinks.companyId) params.set("companyId", entityLinks.companyId);
      if (entityLinks.contactId) params.set("contactId", entityLinks.contactId);
      if (entityLinks.dealId) params.set("dealId", entityLinks.dealId);

      const res = await fetch(`/api/activities?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      setItems((prev) => [...prev, ...data.items]);
      setTotal(data.total);
      setPage(nextPage);
    } finally {
      setLoadingMore(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          subject,
          body: body.trim() || undefined,
          followUpAt: followUpAt.trim() || undefined,
          followUpTitle: followUpTitle.trim() || undefined,
          followUpPriority,
          ...entityLinks,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Could not log activity.");
        return;
      }

      setItems((prev) => [data.activity as ActivityItem, ...prev]);
      setTotal((prev) => prev + 1);
      setOpen(false);
      setSubject("");
      setBody("");
      setFollowUpAt("");
      setFollowUpTitle("");
      setFollowUpPriority("MEDIUM");
      toast.success(
        data.followUpTask
          ? "Activity logged and follow-up task created."
          : "Activity logged.",
      );
      router.refresh();
    } catch {
      setFormError("Network error. Your input is preserved — please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <span>Timeline</span>
          <Badge variant="secondary">{total}</Badge>
        </CardTitle>
        {canCreate ? (
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Log Activity
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {items.length === 0 ? (
          <p className="text-sm text-slate-600">
            No activities logged yet. Record a call, meeting, or note to build the timeline.
          </p>
        ) : (
          <ol className="space-y-3">
            {items.map((a) => {
              const Icon = TYPE_ICON[a.type] ?? FileText;
              return (
                <li
                  key={a.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className="h-4 w-4 text-[#14635c] shrink-0" aria-hidden="true" />
                      <span className="font-semibold text-slate-900 truncate">{a.subject}</span>
                      <Badge variant="outline">{a.type}</Badge>
                    </div>
                    <span className="text-xs text-slate-500 shrink-0">
                      {formatDateTimeIST(a.occurredAt)}
                    </span>
                  </div>
                  {a.body ? (
                    <p className="mt-1.5 whitespace-pre-wrap text-slate-700">{a.body}</p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>Logged by {a.ownerName}</span>
                    {a.followUpAt ? (
                      <span className="inline-flex items-center gap-1 font-medium text-[#14635c]">
                        <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                        Follow-up: {formatDateTimeIST(a.followUpAt)}
                      </span>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {hasMore ? (
          <div className="flex justify-center pt-1">
            <Button variant="outline" size="sm" onClick={() => void handleLoadMore()} disabled={loadingMore}>
              {loadingMore ? "Loading…" : "Load more activities"}
            </Button>
          </div>
        ) : null}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log activity</DialogTitle>
            <DialogDescription>
              Setting a follow-up date automatically creates a task assigned to you.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            {formError ? (
              <p
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
              >
                {formError}
              </p>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="activity-type">Type</Label>
                <select
                  id="activity-type"
                  value={type}
                  onChange={(e) => setType(e.target.value as "CALL" | "MEETING" | "NOTE")}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1d6f67]"
                >
                  {ACTIVITY_TYPE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="activity-priority">Follow-up priority</Label>
                <select
                  id="activity-priority"
                  value={followUpPriority}
                  onChange={(e) => setFollowUpPriority(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1d6f67]"
                >
                  {TASK_PRIORITY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="activity-subject">
                Subject <span className="text-red-700">*</span>
              </Label>
              <Input
                id="activity-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Discovery call with procurement"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="activity-body">Notes</Label>
              <Textarea
                id="activity-body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Key outcomes, objections, next steps…"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="activity-followup-at">Follow-up date &amp; time</Label>
                <Input
                  id="activity-followup-at"
                  type="datetime-local"
                  value={followUpAt}
                  onChange={(e) => setFollowUpAt(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="activity-followup-title">Follow-up task title</Label>
                <Input
                  id="activity-followup-title"
                  value={followUpTitle}
                  onChange={(e) => setFollowUpTitle(e.target.value)}
                  placeholder="Optional custom title"
                  disabled={!followUpAt}
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save activity"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
