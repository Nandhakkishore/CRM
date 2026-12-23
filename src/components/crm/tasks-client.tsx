"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Circle, Plus, Trash2 } from "lucide-react";
import type { TaskPriority, TaskStatus } from "@prisma/client";
import {
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
  getTaskPriorityMeta,
  getTaskStatusMeta,
} from "@/lib/crm-constants";
import { formatDateTimeIST } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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

export interface TaskRowItem {
  id: string;
  title: string;
  description: string | null;
  dueAt: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  assigneeId: string;
  assigneeName: string;
  linkLabel: string | null;
  linkHref: string | null;
}

export function TasksClient({
  initialTasks,
  initialBucket,
  initialStatus,
  canCreate,
  canDelete,
  canAssignOthers,
  assignees,
  currentUserId,
  autoOpenNew,
}: {
  initialTasks: TaskRowItem[];
  initialBucket: string;
  initialStatus: string;
  canCreate: boolean;
  canDelete: boolean;
  canAssignOthers: boolean;
  assignees: Array<{ id: string; name: string }>;
  currentUserId: string;
  autoOpenNew: boolean;
}) {
  const router = useRouter();
  const [tasks, setTasks] = React.useState<TaskRowItem[]>(initialTasks);
  const [createOpen, setCreateOpen] = React.useState(autoOpenNew);
  const [deleteTarget, setDeleteTarget] = React.useState<TaskRowItem | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [dueAt, setDueAt] = React.useState("");
  const [priority, setPriority] = React.useState<TaskPriority>("MEDIUM");
  const [assigneeId, setAssigneeId] = React.useState(currentUserId);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const pushFilter = (bucket: string, status: string) => {
    const params = new URLSearchParams();
    if (bucket && bucket !== "all") params.set("bucket", bucket);
    if (status) params.set("status", status);
    const qs = params.toString();
    router.push(qs ? `/tasks?${qs}` : "/tasks");
  };

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description: description.trim() || undefined,
          dueAt: dueAt.trim() || undefined,
          priority,
          ...(canAssignOthers && assigneeId ? { assigneeId } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to create task.");
        return;
      }
      setTasks((prev) => [
        {
          id: data.task.id,
          title: data.task.title,
          description: description.trim() || null,
          dueAt: data.task.dueAt,
          priority: data.task.priority,
          status: data.task.status,
          assigneeId: data.task.assigneeId,
          assigneeName: data.task.assignee.name,
          linkLabel: null,
          linkHref: null,
        },
        ...prev,
      ]);
      setCreateOpen(false);
      setTitle("");
      setDescription("");
      setDueAt("");
      setPriority("MEDIUM");
      toast.success("Task created.");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(task: TaskRowItem, nextStatus: TaskStatus) {
    setBusyId(task.id);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Could not update task.");
        return;
      }
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)),
      );
      toast.success(`Task marked ${getTaskStatusMeta(nextStatus).label}.`);
      router.refresh();
    } catch {
      toast.error("Network error while updating task.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      const res = await fetch(`/api/tasks/${deleteTarget.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error ?? "Could not delete task.");
        return;
      }
      setTasks((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      toast.success("Task deleted.");
      setDeleteTarget(null);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Tasks</h1>
          <p className="text-sm text-slate-600">
            Track upcoming follow-ups and stay ahead of due dates.
          </p>
        </div>
        {canCreate ? (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Task
          </Button>
        ) : null}
      </div>

      {/* Bucket & Status Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
        {[
          { key: "all", label: "All" },
          { key: "today", label: "Due Today" },
          { key: "overdue", label: "Overdue" },
          { key: "pending", label: "Pending" },
        ].map((b) => (
          <Button
            key={b.key}
            size="sm"
            variant={initialBucket === b.key ? "default" : "outline"}
            onClick={() => pushFilter(b.key, initialStatus)}
          >
            {b.label}
          </Button>
        ))}

        <div className="ml-auto">
          <label htmlFor="task-status-filter" className="sr-only">
            Filter by status
          </label>
          <select
            id="task-status-filter"
            value={initialStatus}
            onChange={(e) => pushFilter(initialBucket, e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
          >
            <option value="">All statuses</option>
            {TASK_STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {tasks.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-slate-600">
            No tasks match this filter.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {tasks.map((task) => {
            const pMeta = getTaskPriorityMeta(task.priority);
            const sMeta = getTaskStatusMeta(task.status);
            const isDone = task.status === "DONE";
            return (
              <Card key={task.id}>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3 min-w-0">
                    {canCreate ? (
                      <button
                        type="button"
                        disabled={busyId === task.id}
                        aria-label={isDone ? `Mark ${task.title} as To Do` : `Mark ${task.title} as Done`}
                        onClick={() => void handleStatusChange(task, isDone ? "TODO" : "DONE")}
                        className="mt-0.5 text-slate-500 hover:text-green-700 cursor-pointer shrink-0"
                      >
                        {isDone ? (
                          <CheckCircle2 className="h-5 w-5 text-green-700" aria-hidden="true" />
                        ) : (
                          <Circle className="h-5 w-5" aria-hidden="true" />
                        )}
                      </button>
                    ) : null}
                    <div className="min-w-0 space-y-1">
                      <p
                        className={`font-semibold text-sm ${
                          isDone ? "line-through text-slate-500" : "text-slate-900"
                        }`}
                      >
                        {task.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <Badge variant={pMeta.variant}>{pMeta.label}</Badge>
                        <Badge variant={sMeta.variant}>{sMeta.label}</Badge>
                        <span>Assignee: {task.assigneeName}</span>
                        <span>Due: {task.dueAt ? formatDateTimeIST(task.dueAt) : "No due date"}</span>
                        {task.linkHref && task.linkLabel ? (
                          <Link href={task.linkHref} className="text-[#14635c] hover:underline font-medium">
                            {task.linkLabel}
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {canCreate ? (
                      <select
                        aria-label={`Status for ${task.title}`}
                        value={task.status}
                        disabled={busyId === task.id}
                        onChange={(e) => void handleStatusChange(task, e.target.value as TaskStatus)}
                        className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-900"
                      >
                        {TASK_STATUS_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    {canDelete ? (
                      <Button
                        variant="outline"
                        size="icon-sm"
                        aria-label={`Delete ${task.title}`}
                        onClick={() => setDeleteTarget(task)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-700" aria-hidden="true" />
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add task</DialogTitle>
            <DialogDescription>Schedule a follow-up with priority and due date.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            {error ? (
              <p role="alert" className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-900">
                {error}
              </p>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="task-title">
                Title <span className="text-red-700">*</span>
              </Label>
              <Input
                id="task-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="task-due-at">Due date &amp; time</Label>
                <Input
                  id="task-due-at"
                  type="datetime-local"
                  value={dueAt}
                  onChange={(e) => setDueAt(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="task-priority">Priority</Label>
                <select
                  id="task-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
                >
                  {TASK_PRIORITY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {canAssignOthers ? (
              <div className="space-y-1.5">
                <Label htmlFor="task-assignee">Assignee</Label>
                <select
                  id="task-assignee"
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
                >
                  {assignees.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="task-description">Description</Label>
              <Textarea
                id="task-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Creating…" : "Create task"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.title ?? "task"}?`}
        description="This task will be soft-deleted."
        confirmLabel="Delete task"
        destructive
        loading={busyId === deleteTarget?.id}
        onConfirm={handleDelete}
      />
    </div>
  );
}
