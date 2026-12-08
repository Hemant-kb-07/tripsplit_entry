"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { CategoryBreakdownItem, DaySpendingItem } from "@/lib/settlement";
import { useThemeMode } from "@/lib/theme";
import { formatPaise } from "@/lib/utils";
import type { ExpenseCategory } from "@/types/trip";

interface TripAnalyticsChartsProps {
  currency: string;
  categoryBreakdown: CategoryBreakdownItem[];
  dayWiseBreakdown: DaySpendingItem[];
}

const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  stay: "#6366f1",
  food: "#f59e0b",
  transport: "#0ea5e9",
  activities: "#10b981",
  shopping: "#ec4899",
  other: "#64748b",
};

export function TripAnalyticsCharts({
  currency,
  categoryBreakdown,
  dayWiseBreakdown,
}: TripAnalyticsChartsProps) {
  const isClient = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const theme = useThemeMode();
  const isDark = theme === "dark";

  const tooltipContentStyle: React.CSSProperties = isDark
    ? {
        backgroundColor: "#0f172a",
        borderColor: "#1e293b",
        borderRadius: "0.75rem",
        color: "#f8fafc",
        fontSize: "12px",
      }
    : {
        backgroundColor: "#ffffff",
        borderColor: "#e2e8f0",
        borderRadius: "0.75rem",
        color: "#0f172a",
        fontSize: "12px",
      };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {/* Category Breakdown Chart */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Category Breakdown</CardTitle>
          <CardDescription>
            Where the group budget went across categories.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {categoryBreakdown.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              No category expenses to chart.
            </p>
          ) : (
            <>
              <div className="h-56 w-full">
                {isClient && (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryBreakdown}
                        dataKey="amount"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={3}
                        stroke={isDark ? "#0f172a" : "#ffffff"}
                      >
                        {categoryBreakdown.map((entry) => (
                          <Cell
                            key={entry.category}
                            fill={CATEGORY_COLORS[entry.category] ?? "#64748b"}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={tooltipContentStyle}
                        itemStyle={{ color: isDark ? "#f8fafc" : "#0f172a" }}
                        formatter={(value) => {
                          const num = Number(value) || 0;
                          return formatPaise(Math.round(num * 100), currency);
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="space-y-1.5">
                {categoryBreakdown.map((item) => (
                  <div
                    key={item.category}
                    className="flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            CATEGORY_COLORS[item.category] ?? "#64748b",
                        }}
                      />
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {item.label}
                      </span>
                      <span className="text-slate-400 dark:text-slate-500">
                        ({item.percentage}%)
                      </span>
                    </div>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {formatPaise(item.amountPaise, currency)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Day-Wise Spending Chart */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Day-Wise Spending</CardTitle>
          <CardDescription>
            Daily spend trend across the trip timeline.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {dayWiseBreakdown.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              No dated expenses to chart.
            </p>
          ) : (
            <div className="h-72 w-full">
              {isClient && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dayWiseBreakdown}
                    margin={{ top: 8, right: 8, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={isDark ? "#1e293b" : "#e2e8f0"}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{
                        fontSize: 11,
                        fill: isDark ? "#94a3b8" : "#64748b",
                      }}
                      axisLine={{ stroke: isDark ? "#334155" : "#cbd5e1" }}
                    />
                    <YAxis
                      tick={{
                        fontSize: 11,
                        fill: isDark ? "#94a3b8" : "#64748b",
                      }}
                      axisLine={{ stroke: isDark ? "#334155" : "#cbd5e1" }}
                      width={55}
                    />
                    <Tooltip
                      contentStyle={tooltipContentStyle}
                      itemStyle={{ color: isDark ? "#34d399" : "#059669" }}
                      labelStyle={{ color: isDark ? "#cbd5e1" : "#334155" }}
                      cursor={{
                        fill: isDark
                          ? "rgba(30, 41, 59, 0.5)"
                          : "rgba(241, 245, 249, 0.7)",
                      }}
                      formatter={(value) => {
                        const num = Number(value) || 0;
                        return [
                          formatPaise(Math.round(num * 100), currency),
                          "Spent",
                        ];
                      }}
                    />
                    <Bar
                      dataKey="amount"
                      fill={isDark ? "#10b981" : "#059669"}
                      radius={[6, 6, 0, 0]}
                      maxBarSize={44}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
