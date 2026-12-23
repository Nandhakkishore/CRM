"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Bell, CheckCheck } from "lucide-react";
import { formatDateTimeIST } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export interface NotificationItem {
  id: string;
  title: string;
  body: string | null;
  entityType: string | null;
  entityId: string | null;
  readAt: string | null;
  createdAt: string;
}

function getEntityHref(type: string | null, id: string | null): string | null {
  if (!type || !id) return null;
  if (type === "lead") return `/leads/${id}`;
  if (type === "deal") return `/deals/${id}`;
  if (type === "task") return "/tasks";
  if (type === "company") return `/companies/${id}`;
  if (type === "contact") return `/contacts/${id}`;
  return null;
}

export function NotificationsClient({ initialItems }: { initialItems: NotificationItem[] }) {
  const router = useRouter();
  const [items, setItems] = React.useState(initialItems);
  const unreadCount = items.filter((i) => !i.readAt).length;

  async function markRead(payload: { id?: string; markAll?: boolean }) {
    const res = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      toast.error("Could not update notifications.");
      return;
    }
    const now = new Date().toISOString();
    setItems((prev) =>
      prev.map((item) =>
        payload.markAll || item.id === payload.id ? { ...item, readAt: item.readAt ?? now } : item,
      ),
    );
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Notifications</h1>
          <p className="text-sm text-slate-600">{unreadCount} unread</p>
        </div>
        {unreadCount > 0 ? (
          <Button variant="outline" size="sm" onClick={() => void markRead({ markAll: true })}>
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            Mark all read
          </Button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <Bell className="h-8 w-8 text-slate-400" aria-hidden="true" />
            <p className="mt-3 text-sm text-slate-600">You&apos;re all caught up.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => {
            const href = getEntityHref(n.entityType, n.entityId);
            return (
              <Card
                key={n.id}
                className={n.readAt ? "bg-white" : "border-[#c7ddd9] bg-[#e6f1ef]/50"}
              >
                <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-semibold text-sm text-slate-900">
                      {href ? (
                        <Link href={href} className="text-[#14635c] hover:underline">
                          {n.title}
                        </Link>
                      ) : (
                        n.title
                      )}
                    </p>
                    {n.body ? <p className="text-xs text-slate-600">{n.body}</p> : null}
                    <p className="text-xs text-slate-500">{formatDateTimeIST(n.createdAt)}</p>
                  </div>
                  {!n.readAt ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void markRead({ id: n.id })}
                    >
                      Mark read
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
