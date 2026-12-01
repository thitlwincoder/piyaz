import "server-only";

import { withUserContextRead } from "@/lib/db/rls";
import { normalizeExecuteResult } from "@/lib/db/raw";
import {
  usageByDayStmt,
  usageByModelStmt,
  usageTotalsStmt,
} from "@/lib/db/raw/usage";
import type { AuthContext } from "@/lib/auth/context";

/** Rolled-up token and cost totals for one project. */
export interface UsageTotals {
  input: number;
  output: number;
  reasoning: number;
  cacheRead: number;
  /** `null` when no row carried a cost — never assume zero. */
  cost: number | null;
  sessions: number;
  models: number;
}

/** One day of usage. */
export interface UsageDay {
  day: string;
  input: number;
  output: number;
}

/** One model's share of a project's usage. */
export interface UsageByModel {
  model: string;
  provider: string;
  input: number;
  output: number;
  cost: number | null;
}

/** Full usage report for a project. */
export interface ProjectUsage {
  totals: UsageTotals;
  byDay: UsageDay[];
  byModel: UsageByModel[];
}

/**
 * Read a project's ingested usage.
 *
 * Runs inside the caller's RLS-scoped read frame, so `usage_records` rows are
 * limited to projects the caller can see; the project filter is a second,
 * narrower fence rather than the only one.
 *
 * @param ctx - Caller auth context.
 * @param projectId - Project UUID already access-checked by the caller.
 * @param opts - Optional `since` lower bound (ISO date or instant).
 * @returns Totals plus per-day and per-model breakdowns.
 */
export async function getProjectUsage(
  ctx: AuthContext,
  projectId: string,
  opts: { since?: string } = {},
): Promise<ProjectUsage> {
  const since = opts.since ?? null;

  const [totalsRaw, daysRaw, modelsRaw] = await withUserContextRead(
    ctx.userId,
    (read) => [
      usageTotalsStmt(read, projectId, since),
      usageByDayStmt(read, projectId, since),
      usageByModelStmt(read, projectId, since),
    ],
  );

  const [totals] = normalizeExecuteResult<UsageTotals>(totalsRaw);
  return {
    totals: totals ?? {
      input: 0,
      output: 0,
      reasoning: 0,
      cacheRead: 0,
      cost: null,
      sessions: 0,
      models: 0,
    },
    byDay: normalizeExecuteResult<UsageDay>(daysRaw),
    byModel: normalizeExecuteResult<UsageByModel>(modelsRaw),
  };
}
