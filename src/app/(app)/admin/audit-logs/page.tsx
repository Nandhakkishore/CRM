import Link from "next/link";
import type { Metadata } from "next";
import type { AuditOutcome, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { formatDateTimeIST } from "@/lib/format";
import { requirePagePermission } from "@/lib/session-guard";
import { parsePagination } from "@/lib/utils";
import { Pagination } from "@/components/crm/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Audit Logs",
};

export const dynamic = "force-dynamic";

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePagePermission("audit_logs", "read_all");
  const sp = await searchParams;
  const getParam = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]) ?? "";

  const outcome = getParam("outcome").trim();
  const q = getParam("q").trim();
  const { page, pageSize, skip } = parsePagination(sp.page, 25);

  const where: Prisma.AuditLogWhereInput = {
    ...(["SUCCESS", "DENIED", "FAILURE"].includes(outcome)
      ? { outcome: outcome as AuditOutcome }
      : {}),
    ...(q
      ? {
          OR: [
            { actorEmail: { contains: q, mode: "insensitive" } },
            { action: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, logs] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { occurredAt: "desc" },
      skip,
      take: pageSize,
      select: {
        id: true,
        occurredAt: true,
        actorEmail: true,
        actorRole: true,
        action: true,
        outcome: true,
        entityType: true,
        entityId: true,
        ipAddress: true,
      },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Audit Logs</h1>
        <p className="text-sm text-slate-600">
          Append-only security and data change history ({total.toLocaleString("en-IN")} events).
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: "", label: "All outcomes" },
          { key: "SUCCESS", label: "Success" },
          { key: "DENIED", label: "Denied" },
          { key: "FAILURE", label: "Failure" },
        ].map((f) => (
          <Button
            key={f.key || "all"}
            size="sm"
            variant={outcome === f.key ? "default" : "outline"}
            asChild
          >
            <Link href={f.key ? `/admin/audit-logs?outcome=${f.key}` : "/admin/audit-logs"}>
              {f.label}
            </Link>
          </Button>
        ))}
      </div>

      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Audit logs table">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Outcome</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {formatDateTimeIST(l.occurredAt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-900">{l.action}</td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          l.outcome === "SUCCESS"
                            ? "success"
                            : l.outcome === "DENIED"
                              ? "destructive"
                              : "warning"
                        }
                      >
                        {l.outcome}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <p className="font-medium text-slate-900">{l.actorEmail ?? "anonymous"}</p>
                      {l.actorRole ? (
                        <p className="text-[11px] text-slate-500">{l.actorRole.replaceAll("_", " ")}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {l.entityType ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{l.ipAddress ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            basePath="/admin/audit-logs"
            page={page}
            totalPages={totalPages}
            total={total}
            pageSize={pageSize}
            searchParams={{ outcome: outcome || undefined, q: q || undefined }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
