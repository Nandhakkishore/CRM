"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

export interface ReportsChartPayload {
  leadsByStatus: Array<{ label: string; count: number }>;
  leadsBySource: Array<{ label: string; count: number }>;
  dealsByStage: Array<{
    stageName: string;
    count: number;
    valueRupees: number;
    valueFormatted: string;
  }>;
  wonLost: {
    wonCount: number;
    wonValueFormatted: string;
    lostCount: number;
    lostValueFormatted: string;
    winRatePct: number;
  };
}

const LazyChartsInner = dynamic(
  () => import("@/components/crm/reports-charts-inner").then((m) => m.ReportsChartsInner),
  {
    ssr: false,
    loading: () => (
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-72 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl lg:col-span-2" />
      </div>
    ),
  },
);

export function ReportsCharts({ data }: { data: ReportsChartPayload }) {
  return <LazyChartsInner data={data} />;
}
