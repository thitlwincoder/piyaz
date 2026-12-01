"use client";

import type { UsageDay } from "@/lib/data/usage";
import { buildCalendar } from "./calendar";
import { compact } from "./format";

interface UsageCalendarProps {
  /** @param data - Sparse per-day totals, newest first (as the read path returns them). */
  data: UsageDay[];
  /** @param weeks - Column count; 26 is roughly half a year. */
  weeks?: number;
}

/** Opacity per intensity bucket; index 0 is an empty day. */
const LEVEL_OPACITY = [0, 0.25, 0.45, 0.7, 1] as const;

/**
 * GitHub-style contribution grid of daily token usage.
 *
 * Columns are weeks (Sunday-first), rows are weekdays. The grid math lives in
 * `calendar.ts` so it can be tested without a renderer.
 *
 * @param props - Daily rows and column count.
 * @returns Scrollable calendar heatmap.
 */
export function UsageCalendar({ data, weeks = 26 }: UsageCalendarProps) {
  const { columns, monthLabels, totalDays, busiest } = buildCalendar(
    data,
    weeks,
  );

  return (
    <div className="w-full overflow-x-auto">
      <div
        role="img"
        aria-label={`Daily token usage over ${totalDays} days; busiest day ${compact(busiest)} tokens`}
        className="inline-flex min-w-full flex-col gap-1"
      >
        <div className="relative ml-6 h-3">
          {monthLabels.map(({ index, label }) => (
            <span
              key={`${label}-${index}`}
              className="absolute text-[10px] text-muted-foreground"
              style={{ left: `${index * 12}px` }}
            >
              {label}
            </span>
          ))}
        </div>

        <div className="flex gap-1">
          <div className="flex w-5 flex-col gap-[2px] text-[9px] leading-[10px] text-muted-foreground">
            <span />
            <span>Mon</span>
            <span />
            <span>Wed</span>
            <span />
            <span>Fri</span>
            <span />
          </div>

          <div className="flex gap-[2px]">
            {columns.map((col, ci) => (
              <div key={ci} className="flex flex-col gap-[2px]">
                {col.map((cell, ri) => (
                  <div
                    key={cell.day ?? `pad-${ci}-${ri}`}
                    title={
                      cell.day
                        ? `${cell.day} · ${compact(cell.input)} in / ${compact(cell.output)} out`
                        : undefined
                    }
                    className="size-[10px] rounded-[2px]"
                    style={{
                      backgroundColor:
                        cell.level === 0
                          ? "var(--color-surface-hover)"
                          : "var(--color-done)",
                      opacity: cell.level === 0 ? 1 : LEVEL_OPACITY[cell.level],
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-muted-foreground">
          <span className="mr-1">Less</span>
          {LEVEL_OPACITY.map((opacity, i) => (
            <span
              key={i}
              className="size-[10px] rounded-[2px]"
              style={{
                backgroundColor:
                  i === 0 ? "var(--color-surface-hover)" : "var(--color-done)",
                opacity: i === 0 ? 1 : opacity,
              }}
            />
          ))}
          <span className="ml-1">More</span>
        </div>
      </div>
    </div>
  );
}
