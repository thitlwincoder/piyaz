"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { USAGE_TONE } from "./colors";
import type { UsageDay } from "@/lib/data/usage";

interface UsageChartProps {
  /** @param data - Per-day totals, newest first (as the read path returns them). */
  data: UsageDay[];
  /** @param days - How many days to plot; the oldest are dropped. */
  days?: number;
}

/** Compact token count carried over from the view's stat tiles. */
function compact(n: number): string {
  if (n < 1000) return `${n}`;
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}K`;
  if (n < 1_000_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  return `${(n / 1_000_000_000).toFixed(2)}B`;
}

/** `2026-10-19` → `Oct 19`, without pulling a date library. */
function shortDay(day: string): string {
  const [, m, d] = day.split("-");
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return `${months[Number(m) - 1] ?? m} ${Number(d)}`;
}

/**
 * Daily token chart — input stacked under output, one bar per day.
 *
 * Recharts is mounted only on the client (see the dynamic import in
 * `UsageView`): it measures its container, so server-rendering it buys
 * nothing and risks a hydration mismatch.
 *
 * @param props - Daily rows and the window size.
 * @returns A responsive stacked bar chart.
 */
export function UsageChart({ data, days = 30 }: UsageChartProps) {
  // The read path returns newest-first; charts read left-to-right oldest-first.
  const rows = data
    .slice(0, days)
    .reverse()
    .map((d) => ({ ...d, label: shortDay(d.day) }));

  if (rows.length === 0) {
    return (
      <p className="px-1 py-6 text-xs text-muted-foreground">
        No daily data to plot yet.
      </p>
    );
  }

  return (
    <div className="h-56 w-full" role="img" aria-label="Tokens per day">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          margin={{ top: 4, right: 4, bottom: 0, left: -12 }}
        >
          <CartesianGrid
            stroke="var(--border)"
            strokeOpacity={0.5}
            vertical={false}
          />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
            interval="preserveStartEnd"
            minTickGap={24}
          />
          <YAxis
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={false}
            width={48}
            tickFormatter={compact}
          />
          <Tooltip
            cursor={{ fill: "var(--border)", fillOpacity: 0.35 }}
            contentStyle={{
              background: "var(--background)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              fontSize: 12,
              color: "var(--foreground)",
            }}
            formatter={(value, name) => [
              Number(value ?? 0).toLocaleString("en-US"),
              name === "input" ? "in" : "out",
            ]}
          />
          <Legend
            verticalAlign="top"
            height={24}
            iconSize={8}
            iconType="circle"
            wrapperStyle={{ fontSize: 11, color: "var(--muted-foreground)" }}
          />
          <Bar dataKey="input" name="in" stackId="t" fill={USAGE_TONE.input} />
          <Bar
            dataKey="output"
            name="out"
            stackId="t"
            fill={USAGE_TONE.output}
            radius={[3, 3, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
