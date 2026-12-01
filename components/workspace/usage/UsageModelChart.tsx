"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { UsageByModel } from "@/lib/data/usage";
import { modelColor } from "./colors";
import { compact, formatCost } from "./format";

interface UsageModelChartProps {
  /** @param data - Per-model totals. */
  data: UsageByModel[];
}

/** Largest number of distinct slices before the tail is grouped. */
const MAX_SLICES = 8;

/** One donut slice. */
interface Slice {
  key: string;
  label: string;
  value: number;
  color: string;
  /** Summed cost, or null when no model in the slice reported one. */
  cost: number | null;
}

/**
 * Donut of total tokens per model, with a legend carrying share and totals.
 *
 * Colour comes from the same hash as the table dot, so a model reads the same
 * in both places. Past {@link MAX_SLICES} distinct models the tail is folded
 * into a muted "other" slice instead of rendering an unreadable ring.
 *
 * @param props - Per-model rows.
 * @returns Donut plus legend.
 */
export function UsageModelChart({ data }: UsageModelChartProps) {
  const rows = data
    .map((m) => ({
      key: `${m.provider}/${m.model}`,
      label: m.model,
      value: m.input + m.output,
      color: modelColor(`${m.provider}/${m.model}`),
      cost: m.cost,
    }))
    .sort((a, b) => b.value - a.value);

  const head = rows.slice(0, MAX_SLICES - 1);
  const tail = rows.slice(MAX_SLICES - 1);
  const slices: Slice[] =
    tail.length > 1
      ? [
          ...head,
          {
            key: "other",
            label: `other (${tail.length})`,
            value: tail.reduce((sum, r) => sum + r.value, 0),
            color: "var(--color-todo)",
            cost: tail.every((r) => r.cost === null)
              ? null
              : tail.reduce((sum, r) => sum + (r.cost ?? 0), 0),
          },
        ]
      : rows;

  const total = slices.reduce((sum, s) => sum + s.value, 0);
  if (total === 0) {
    return (
      <p className="px-1 py-6 text-xs text-muted-foreground">
        No model data to plot yet.
      </p>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative h-36 w-36 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="label"
              innerRadius="58%"
              outerRadius="88%"
              paddingAngle={2}
              stroke="none"
              isAnimationActive={false}
            >
              {slices.map((s) => (
                <Cell key={s.key} fill={s.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                background: "var(--background)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                fontSize: 12,
                color: "var(--foreground)",
              }}
              formatter={(value, name) => [
                compact(Number(value ?? 0)),
                String(name),
              ]}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-sm">{compact(total)}</span>
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
            tokens
          </span>
        </div>
      </div>

      <ul className="min-w-0 flex-1 space-y-1">
        {slices.map((s) => (
          <li key={s.key} className="flex items-baseline gap-2 text-xs">
            <span
              aria-hidden="true"
              className="mt-[3px] size-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: s.color }}
            />
            <span className="min-w-0 flex-1 truncate font-mono">{s.label}</span>
            <span className="w-12 text-right text-muted-foreground">
              {((s.value / total) * 100).toFixed(0)}%
            </span>
            <span className="w-14 text-right font-mono">
              {compact(s.value)}
            </span>
            <span className="w-12 text-right font-mono text-muted-foreground">
              {formatCost(s.cost)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
