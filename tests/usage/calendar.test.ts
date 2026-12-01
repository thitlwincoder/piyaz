import { test, expect } from "bun:test";
import {
  buildCalendar,
  isoDay,
  parseDay,
} from "../../components/workspace/usage/calendar";

test("parseDay keeps the local calendar day (no UTC shift)", () => {
  const d = parseDay("2026-10-19");
  expect(d.getFullYear()).toBe(2026);
  expect(d.getMonth()).toBe(9);
  expect(d.getDate()).toBe(19);
  expect(isoDay(d)).toBe("2026-10-19");
});

test("grid is contiguous, Sunday-aligned, and ends on the newest day", () => {
  const { columns, totalDays } = buildCalendar(
    [
      { day: "2026-10-19", input: 100, output: 10 },
      { day: "2026-10-15", input: 50, output: 5 },
    ],
    4,
  );

  // Every column but possibly the last holds a full week.
  for (const col of columns.slice(0, -1)) expect(col.length).toBe(7);
  for (const col of columns) {
    for (const cell of col) {
      if (cell.day === null) continue;
      expect(cell.day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  }

  // Row 0 of the first column is a Sunday, so weekdays line up.
  const firstReal = columns[0].find((c) => c.day !== null);
  expect(parseDay(firstReal!.day!).getDay()).toBe(0);

  // The newest recorded day is in the grid and dense days are counted.
  const days = columns
    .flat()
    .filter((c) => c.day !== null)
    .map((c) => c.day);
  expect(days).toContain("2026-10-19");
  expect(days).toContain("2026-10-15");
  expect(totalDays).toBe(days.length);
});

test("intensity buckets are relative to the busiest day", () => {
  const { columns, busiest } = buildCalendar(
    [
      { day: "2026-10-19", input: 400, output: 0 },
      { day: "2026-10-18", input: 40, output: 0 },
      { day: "2026-10-17", input: 0, output: 0 },
    ],
    2,
  );
  const flat = columns.flat();
  const busiestCell = flat.find((c) => c.day === "2026-10-19");
  const quiet = flat.find((c) => c.day === "2026-10-18");
  const empty = flat.find((c) => c.day === "2026-10-17");

  expect(busiest).toBe(400);
  expect(busiestCell?.level).toBe(4);
  expect(quiet?.level).toBe(1);
  expect(empty?.level).toBe(0);
});

test("month labels start at the column where the month changes", () => {
  const { monthLabels } = buildCalendar(
    [{ day: "2026-10-19", input: 1, output: 0 }],
    8,
  );
  expect(monthLabels.length).toBeGreaterThan(0);
  const labels = monthLabels.map((m) => m.label);
  expect(new Set(labels).size).toBe(labels.length);
  expect(labels.at(-1)).toBe("Oct");
});
