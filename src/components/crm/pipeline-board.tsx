"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { toast } from "sonner";
import { ArrowRightLeft, GripVertical, Plus } from "lucide-react";
import type { StageKey } from "@prisma/client";
import { STAGE_BADGE_VARIANTS, STAGE_LABELS, STAGE_ORDER } from "@/lib/crm-constants";
import { formatDateIST, formatINRFromPaise } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface PipelineDealCard {
  id: string;
  title: string;
  valuePaise: string;
  valueFormatted: string;
  expectedCloseDate: string | null;
  lostReason: string | null;
  ownerId: string;
  ownerName: string;
  companyName: string | null;
}

export interface PipelineColumnData {
  stageKey: StageKey;
  stageName: string;
  count: number;
  totalPaise: string;
  totalFormatted: string;
  hasMore: boolean;
  deals: PipelineDealCard[];
}

function DealCard({
  deal,
  stageKey,
  canEdit,
  onMoveRequest,
}: {
  deal: PipelineDealCard;
  stageKey: StageKey;
  canEdit: boolean;
  onMoveRequest: (deal: PipelineDealCard, fromStage: StageKey, toStage: StageKey) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: deal.id,
    data: { fromStage: stageKey },
    disabled: !canEdit,
  });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.55 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="rounded-lg border border-slate-200 bg-white p-3 shadow-xs space-y-2"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-1.5 min-w-0">
          {canEdit ? (
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label={`Drag ${deal.title}`}
              className="mt-0.5 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-grab active:cursor-grabbing shrink-0"
            >
              <GripVertical className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
          <Link
            href={`/deals/${deal.id}`}
            className="text-sm font-semibold text-[#14635c] hover:underline leading-snug break-words min-w-0"
          >
            {deal.title}
          </Link>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-bold text-slate-900">{deal.valueFormatted}</span>
        {deal.expectedCloseDate ? (
          <span className="text-slate-500">Close {formatDateIST(`${deal.expectedCloseDate}T00:00:00Z`)}</span>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs text-slate-600">
        <span className="truncate">{deal.companyName ?? deal.ownerName}</span>

        {/* Accessible non-drag way to change deal stage (WCAG 2.1 AA + mobile) */}
        {canEdit ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs gap-1 shrink-0"
                aria-label={`Move stage for ${deal.title}`}
              >
                <ArrowRightLeft className="h-3 w-3" aria-hidden="true" />
                Move
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Move to stage</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {STAGE_ORDER.filter((s) => s !== stageKey).map((target) => (
                <DropdownMenuItem
                  key={target}
                  onSelect={() => onMoveRequest(deal, stageKey, target)}
                >
                  {STAGE_LABELS[target]}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </div>
  );
}

const STAGE_TOP_ACCENT: Record<StageKey, string> = {
  NEW: "bg-[#2a7b73]",
  QUALIFIED: "bg-[#4a6fa5]",
  PROPOSAL: "bg-[#b5853b]",
  WON: "bg-[#2f7d57]",
  LOST: "bg-[#b35c5c]",
};

function KanbanColumn({
  column,
  canEditFn,
  onMoveRequest,
  onLoadMore,
  loadingMore,
}: {
  column: PipelineColumnData;
  canEditFn: (ownerId: string) => boolean;
  onMoveRequest: (deal: PipelineDealCard, fromStage: StageKey, toStage: StageKey) => void;
  onLoadMore: (stageKey: StageKey) => void;
  loadingMore: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.stageKey });

  return (
    <section
      ref={setNodeRef}
      aria-label={`${column.stageName} stage column`}
      className={`flex flex-col rounded-2xl border overflow-hidden w-full min-w-0 lg:min-w-[215px] xl:min-w-0 transition-colors ${
        isOver ? "border-[#14635c] bg-[#e6f1ef]/70" : "border-[#e0dcd2] bg-[#efede7]/80"
      }`}
    >
      <div className={`h-[3px] w-full ${STAGE_TOP_ACCENT[column.stageKey]}`} aria-hidden="true" />
      <div className="p-2.5 flex flex-col flex-1">
      <div className="mb-3 flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2">
          <Badge variant={STAGE_BADGE_VARIANTS[column.stageKey]}>{column.stageName}</Badge>
          <span className="tabular-nums text-xs font-semibold text-slate-700">{column.count}</span>
        </div>
        <span className="tabular-nums text-xs font-bold text-slate-900">{column.totalFormatted}</span>
      </div>

      <div className="flex-1 space-y-2.5 min-h-[120px]">
        {column.deals.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white/50 py-8 text-center text-xs text-slate-600">
            No deals in {column.stageName}
          </p>
        ) : (
          column.deals.map((deal) => (
            <DealCard
              key={deal.id}
              deal={deal}
              stageKey={column.stageKey}
              canEdit={canEditFn(deal.ownerId)}
              onMoveRequest={onMoveRequest}
            />
          ))
        )}
      </div>

      {column.hasMore ? (
        <Button
          variant="outline"
          size="sm"
          className="mt-3 w-full"
          disabled={loadingMore}
          onClick={() => onLoadMore(column.stageKey)}
        >
          {loadingMore ? "Loading…" : "Load more"}
        </Button>
      ) : null}
      </div>
    </section>
  );
}

export function PipelineBoard({
  initialColumns,
  canCreate,
  canUpdateAll,
  canUpdateOwn,
  currentUserId,
  q,
  owner,
}: {
  initialColumns: PipelineColumnData[];
  canCreate: boolean;
  canUpdateAll: boolean;
  canUpdateOwn: boolean;
  currentUserId: string;
  q: string;
  owner: string;
}) {
  const router = useRouter();
  const [columns, setColumns] = React.useState<PipelineColumnData[]>(initialColumns);
  const [loadingStage, setLoadingStage] = React.useState<StageKey | null>(null);

  // Lost Reason modal state
  const [pendingLost, setPendingLost] = React.useState<{
    deal: PipelineDealCard;
    fromStage: StageKey;
  } | null>(null);
  const [lostReason, setLostReason] = React.useState("");
  const [lostError, setLostError] = React.useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const canEditDeal = (ownerId: string) =>
    canUpdateAll || (canUpdateOwn && ownerId === currentUserId);

  function applyOptimisticMove(
    cols: PipelineColumnData[],
    deal: PipelineDealCard,
    fromStage: StageKey,
    toStage: StageKey,
    nextLostReason?: string,
  ): PipelineColumnData[] {
    const dealValue = BigInt(deal.valuePaise);
    return cols.map((col) => {
      if (col.stageKey === fromStage) {
        const nextPaise = BigInt(col.totalPaise) - dealValue;
        return {
          ...col,
          count: Math.max(0, col.count - 1),
          totalPaise: nextPaise.toString(),
          totalFormatted: formatINRFromPaise(nextPaise),
          deals: col.deals.filter((d) => d.id !== deal.id),
        };
      }
      if (col.stageKey === toStage) {
        const nextPaise = BigInt(col.totalPaise) + dealValue;
        return {
          ...col,
          count: col.count + 1,
          totalPaise: nextPaise.toString(),
          totalFormatted: formatINRFromPaise(nextPaise),
          deals: [
            { ...deal, lostReason: toStage === "LOST" ? (nextLostReason ?? null) : null },
            ...col.deals,
          ],
        };
      }
      return col;
    });
  }

  async function commitStageMove(
    deal: PipelineDealCard,
    fromStage: StageKey,
    toStage: StageKey,
    reason?: string,
  ) {
    const snapshot = columns;
    setColumns((prev) => applyOptimisticMove(prev, deal, fromStage, toStage, reason));

    try {
      const res = await fetch(`/api/deals/${deal.id}/stage`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stageKey: toStage,
          ...(toStage === "LOST" ? { lostReason: reason } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setColumns(snapshot);
        toast.error(data.error ?? "Failed to move deal. Changes rolled back.");
        return;
      }
      toast.success(`Moved "${deal.title}" to ${STAGE_LABELS[toStage]}.`);
      router.refresh();
    } catch {
      setColumns(snapshot);
      toast.error("Network error. Deal reverted to previous stage.");
    }
  }

  function handleMoveRequest(deal: PipelineDealCard, fromStage: StageKey, toStage: StageKey) {
    if (fromStage === toStage) return;
    if (toStage === "LOST") {
      setPendingLost({ deal, fromStage });
      setLostReason("");
      setLostError(null);
      return;
    }
    void commitStageMove(deal, fromStage, toStage);
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;
    const toStage = over.id as StageKey;
    const fromStage = active.data.current?.fromStage as StageKey | undefined;
    if (!fromStage || !STAGE_ORDER.includes(toStage) || fromStage === toStage) return;

    const sourceCol = columns.find((c) => c.stageKey === fromStage);
    const deal = sourceCol?.deals.find((d) => d.id === active.id);
    if (!deal) return;

    handleMoveRequest(deal, fromStage, toStage);
  }

  async function handleLoadMore(stageKey: StageKey) {
    const col = columns.find((c) => c.stageKey === stageKey);
    if (!col) return;
    setLoadingStage(stageKey);
    try {
      const params = new URLSearchParams({
        stage: stageKey,
        offset: String(col.deals.length),
        limit: "20",
      });
      if (q) params.set("q", q);
      if (owner) params.set("owner", owner);

      const res = await fetch(`/api/pipeline?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      const updatedCol = (data.columns as PipelineColumnData[])[0];
      if (!updatedCol) return;

      setColumns((prev) =>
        prev.map((c) =>
          c.stageKey === stageKey
            ? {
                ...c,
                deals: [...c.deals, ...updatedCol.deals],
                hasMore: updatedCol.hasMore,
              }
            : c,
        ),
      );
    } finally {
      setLoadingStage(null);
    }
  }

  async function handleSubmitLost(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingLost) return;
    if (lostReason.trim().length < 2) {
      setLostError("Please provide a reason for marking this deal as Lost.");
      return;
    }
    const { deal, fromStage } = pendingLost;
    setPendingLost(null);
    await commitStageMove(deal, fromStage, "LOST", lostReason.trim());
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Sales Pipeline</h1>
          <p className="text-sm text-slate-600">
            Drag deals across stages or use the <strong>Move</strong> button on any card. Values in INR.
          </p>
        </div>
        {canCreate ? (
          <Button asChild>
            <Link href="/deals/new">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Deal
            </Link>
          </Button>
        ) : null}
      </div>

      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:flex lg:overflow-x-auto lg:pb-2 xl:grid xl:grid-cols-5 xl:overflow-visible">
          {columns.map((col) => (
            <KanbanColumn
              key={col.stageKey}
              column={col}
              canEditFn={canEditDeal}
              onMoveRequest={handleMoveRequest}
              onLoadMore={handleLoadMore}
              loadingMore={loadingStage === col.stageKey}
            />
          ))}
        </div>
      </DndContext>

      <Dialog open={Boolean(pendingLost)} onOpenChange={(o) => !o && setPendingLost(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark deal as Lost</DialogTitle>
            <DialogDescription>
              A reason is required when closing &ldquo;{pendingLost?.deal.title}&rdquo; as Lost.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitLost} className="space-y-4">
            {lostError ? (
              <p role="alert" className="text-sm text-red-700">
                {lostError}
              </p>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="lost-reason">
                Lost reason <span className="text-red-700">*</span>
              </Label>
              <Textarea
                id="lost-reason"
                value={lostReason}
                onChange={(e) => setLostReason(e.target.value)}
                placeholder="e.g. Budget frozen until Q2, chose competitor…"
                required
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPendingLost(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive">
                Mark as Lost
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
