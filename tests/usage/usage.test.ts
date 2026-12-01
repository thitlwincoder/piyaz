import { test, expect } from "bun:test";
import { formatProjectUsage } from "@/lib/graph/format-responses";
import { localDay } from "../../scripts/usage/types";

test("localDay formats the host-local calendar day", () => {
  const ms = new Date(2026, 9, 19, 23, 30).getTime();
  const day = localDay(ms);
  expect(day).toBe("2026-10-19");
  // Local, not UTC: an evening session must not roll into the next day.
  expect(new Date(ms).getDate()).toBe(Number(day.slice(8)));
});

test("formatProjectUsage reports tokens, cost and both breakdowns", () => {
  const text = formatProjectUsage("ITS", {
    totals: {
      input: 23927692,
      output: 1128167,
      reasoning: 849008,
      cacheRead: 910103394,
      cost: 1.5,
      sessions: 20,
      models: 4,
    },
    byDay: [{ day: "2026-10-19", input: 1606189, output: 66340 }],
    byModel: [
      {
        model: "space-bunny",
        provider: "opencode",
        input: 22321503,
        output: 1061827,
        cost: 1.5,
      },
    ],
  });
  expect(text).toContain("23,927,692 in");
  expect(text).toContain("$1.5000");
  expect(text).toContain("20 sessions");
  expect(text).toContain("opencode/space-bunny");
  expect(text).toContain("2026-10-19");
});

test("formatProjectUsage shows an em dash when no cost was reported", () => {
  const text = formatProjectUsage("ITS", {
    totals: {
      input: 10,
      output: 5,
      reasoning: 0,
      cacheRead: 0,
      cost: null,
      sessions: 1,
      models: 1,
    },
    byDay: [],
    byModel: [{ model: "m", provider: "p", input: 10, output: 5, cost: null }],
  });
  expect(text).toContain("—");
  expect(text).not.toContain("$0");
});

test("formatProjectUsage explains an empty project without inventing zeroes", () => {
  const text = formatProjectUsage("ABC", {
    totals: {
      input: 0,
      output: 0,
      reasoning: 0,
      cacheRead: 0,
      cost: null,
      sessions: 0,
      models: 0,
    },
    byDay: [],
    byModel: [],
  });
  expect(text).toContain("No usage recorded for ABC");
  expect(text).toContain("bun run usage:sync");
});
