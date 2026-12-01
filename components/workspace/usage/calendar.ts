/**
 * Pure calendar-grid math for the usage heatmap.
 *
 * Kept out of the component so the date arithmetic — the part that silently
 * breaks across timezones — is testable without a renderer.
 */
import type { UsageDay } from "@/lib/data/usage";

/** One calendar cell. */
export interface CalendarCell {
  /** `YYYY-MM-DD`, or null for a pad day before the range starts. */
  day: string | null;
  input: number;
  output: number;
  /** Bucket 0-4, where 0 is nothing recorded. */
  level: number;
}

/** Column-major grid plus its labels. */
export interface CalendarGrid {
  /** Week columns, each up to 7 cells (Sun→Sat). */
  columns: CalendarCell[][];
  /** Month labels with the column index they start at. */
  monthLabels: { index: number; label: string }[];
  /** Real (non-pad) days in the grid. */
  totalDays: number;
  /** Busiest single day in the window, in tokens. */
  busiest: number;
}

const MONTHS = [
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

/**
 * Parse `YYYY-MM-DD` as a local date.
 *
 * `new Date("2026-10-19")` is UTC midnight, which lands on the previous day
 * west of Greenwich and shifts every cell by one row.
 *
 * @param day - ISO date string.
 * @returns Local Date at midnight.
 */
export function parseDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Format a local Date back to `YYYY-MM-DD`.
 *
 * @param date - Local Date.
 * @returns ISO date string.
 */
export function isoDay(date: Date): string {
  const m = `${date.getMonth() + 1}`.padStart(2, "0");
  const d = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

/**
 * Build the heatmap grid from sparse daily rows.
 *
 * The window ends at the newest recorded day (not "today"), so a stale sync
 * does not paint a dead tail, and runs back `weeks` columns aligned to Sunday.
 * Intensity is bucketed relative to the busiest day in the window: an
 * absolute scale would flatten a quiet project into one bucket.
 *
 * @param data - Per-day totals, any order; missing days count as zero.
 * @param weeks - Column count.
 * @returns Grid, labels and summary numbers.
 */
export function buildCalendar(data: UsageDay[], weeks: number): CalendarGrid {
  const byDay = new Map(data.map((d) => [d.day, d]));
  const newest = data.reduce<string | null>(
    (acc, d) => (acc === null || d.day > acc ? d.day : acc),
    null,
  );
  const end = newest ? parseDay(newest) : new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - (weeks * 7 - 1));
  start.setDate(start.getDate() - start.getDay());

  const all: CalendarCell[] = [];
  const cursor = new Date(start);
  while (cursor <= end) {
    const day = isoDay(cursor);
    const hit = byDay.get(day);
    all.push({
      day,
      input: hit?.input ?? 0,
      output: hit?.output ?? 0,
      level: 0,
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  const busiest = Math.max(...all.map((c) => c.input + c.output), 0);
  for (const cell of all) {
    const total = cell.input + cell.output;
    cell.level =
      total === 0 || busiest === 0 ? 0 : Math.ceil((total / busiest) * 4);
  }

  const columns: CalendarCell[][] = [];
  for (let i = 0; i < all.length; i += 7) columns.push(all.slice(i, i + 7));
  if (columns.length > 0 && columns[0].length < 7) {
    columns[0] = [
      ...Array.from({ length: 7 - columns[0].length }, () => ({
        day: null,
        input: 0,
        output: 0,
        level: 0,
      })),
      ...columns[0],
    ];
  }

  const monthLabels: { index: number; label: string }[] = [];
  let lastMonth = -1;
  columns.forEach((col, index) => {
    const first = col.find((c) => c.day !== null);
    if (!first?.day) return;
    const month = parseDay(first.day).getMonth();
    if (month !== lastMonth) {
      monthLabels.push({ index, label: MONTHS[month] });
      lastMonth = month;
    }
  });

  return {
    columns,
    monthLabels,
    totalDays: all.filter((c) => c.day !== null).length,
    busiest,
  };
}
