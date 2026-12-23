"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ReportsChartPayload } from "@/components/crm/reports-charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function ReportsChartsInner({ data }: { data: ReportsChartPayload }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Leads by Status</CardTitle>
          <CardDescription>Distribution of leads across lifecycle statuses.</CardDescription>
        </CardHeader>
        <CardContent>
          {data.leadsByStatus.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-600">No leads in this range.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.leadsByStatus}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e2da" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#424d4b" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#424d4b" }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Leads" fill="#2a7b73" radius={[7, 7, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Leads by Source</CardTitle>
          <CardDescription>Acquisition channels contributing leads.</CardDescription>
        </CardHeader>
        <CardContent>
          {data.leadsBySource.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-600">No leads in this range.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.leadsBySource}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e2da" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#424d4b" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#424d4b" }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Leads" fill="#5b8a72" radius={[7, 7, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="text-base">Deals by Stage &amp; Value</CardTitle>
          <CardDescription>Total pipeline value in INR grouped by stage.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.dealsByStage}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e2da" />
                <XAxis dataKey="stageName" tick={{ fontSize: 12, fill: "#424d4b" }} />
                <YAxis tick={{ fontSize: 12, fill: "#424d4b" }} />
                <Tooltip />
                <Bar dataKey="valueRupees" name="Value ₹" fill="#4a6fa5" radius={[7, 7, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
