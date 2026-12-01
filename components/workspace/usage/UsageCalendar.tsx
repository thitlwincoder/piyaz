"use client";

import { useState } from "react";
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

/** Hovered cell plus its position inside the grid, for the floating card. */
interface Hovered {
  day: string;
  input: number;
  output: number;
  left: number;
  top: number;
}

/**
 * GitHub-style contribution grid of daily token usage.
 *
 * Columns are weeks (Sunday-first) and stretch to fill the card: cell size
 * falls out of the width, so the grid is never a fixed strip floating in
 * whitespace. The grid math lives in `calendar.ts` so it is testable without
 * a renderer.
 *
 * @param props - Daily rows and column count.
 * @returns Scrollable calendar heatmap.
 */
export function UsageCalendar({ data, weeks = 26 }: UsageCalendarProps) {
  const { columns, monthLabels, totalDays, busiest } = buildCalendar(
    data,
    weeks,
  );
  const [hovered, setHovered] = useState<Hovered | null>(null);

  return (
    <div className="w-full overflow-x-auto">
      <div className="flex min-w-[420px] flex-col gap-1">
        <div className="relative ml-6 h-3">
          {monthLabels.map(({ index, label }) => (
            <span
              key={`${label}-${index}`}
              className="absolute text-[10px] text-muted-foreground"
              style={{ left: `${(index / columns.length) * 100}%` }}
            >
              {label}
            </span>
          ))}
        </div>

        <div className="flex gap-1">
          {/* Seven equal rows so the labels track fluid cell heights. */}
          <div
            className="grid w-5 gap-[2px] text-[9px] leading-none text-muted-foreground"
            style={{ gridTemplateRows: "repeat(7, 1fr)" }}
          >
            <span />
            <span>Mon</span>
            <span />
            <span>Wed</span>
            <span />
            <span>Fri</span>
            <span />
          </div>

          <div
            role="img"
            aria-label={`Daily token usage over ${totalDays} days; busiest day ${compact(busiest)} tokens`}
            className="relative flex flex-1 gap-[2px]"
            onMouseLeave={() => setHovered(null)}
          >
            {columns.map((col, ci) => (
              <div key={ci} className="flex flex-1 flex-col gap-[2px]">
                {col.map((cell, ri) => (
                  <div
                    key={cell.day ?? `pad-${ci}-${ri}`}
                    onMouseEnter={
                      cell.day
                        ? (e) =>
                            setHovered({
                              day: cell.day as string,
                              input: cell.input,
                              output: cell.output,
                              left: e.currentTarget.offsetLeft,
                              top: e.currentTarget.offsetTop,
                            })
                        : undefined
                    }
                    className="aspect-square w-full rounded-[2px]"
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

            {hovered ? (
              <div
                className="pointer-events-none absolute z-10 min-w-32 rounded-md border border-border-strong bg-surface-raised px-2 py-1.5 text-[11px] shadow-[var(--shadow-float)]"
                style={{
                  left: hovered.left,
                  top: Math.max(hovered.top - 52, 0),
                  transform: "translateX(-25%)",
                }}
              >
                <div className="font-mono text-text-primary">{hovered.day}</div>
                <div className="mt-1 flex items-center gap-1.5 text-text-secondary">
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full"
                    style={{ backgroundColor: "var(--color-planned)" }}
                  />
                  {compact(hovered.input)} in
                </div>
                <div className="flex items-center gap-1.5 text-text-secondary">
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full"
                    style={{ backgroundColor: "var(--color-done)" }}
                  />
                  {compact(hovered.output)} out
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-2 flex items-center justify-end gap-1 text-[10px] text-muted-foreground">
          <span className="mr-1">Less</span>
          {LEVEL_OPACITY.map((opacity, i) => (
            <span
              key={i}
              className="inline-flex h-5 items-center justify-center rounded-md border border-border-strong bg-surface px-1"
            >
              <span
                className="size-2.5 rounded-[2px]"
                style={{
                  backgroundColor:
                    i === 0
                      ? "var(--color-surface-hover)"
                      : "var(--color-done)",
                  opacity: i === 0 ? 1 : opacity,
                }}
              />
            </span>
          ))}
          <span className="ml-1">More</span>
        </div>
      </div>
    </div>
  );
}
