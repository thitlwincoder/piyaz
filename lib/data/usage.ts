import "server-only";

import { withUserContextRead } from "@/lib/db/rls";
import { normalizeExecuteResult } from "@/lib/db/raw";
import {
  usageByDayStmt,
  usageByModelStmt,
  usageBySessionStmt,
  usageProjectContextStmt,
  usageTotalsStmt,
  usageVersionStmt,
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

/** One agent session's share of a project's usage. */
export interface UsageSession {
  sessionId: string;
  title: string | null;
  agent: string;
  firstDay: string;
  lastDay: string;
  input: number;
  output: number;
  cost: number | null;
  models: string;
}

/** Project identity the usage surface renders alongside the numbers. */
export interface UsageProjectContext {
  identifier: string;
  /** Repository directory attribution maps sessions through, or null. */
  repoPath: string | null;
}

/** Full usage report for a project. */
export interface ProjectUsage {
  context: UsageProjectContext;
  totals: UsageTotals;
  byDay: UsageDay[];
  byModel: UsageByModel[];
  bySession: UsageSession[];
}

/** Largest session list the read path returns. */
export const USAGE_SESSION_LIMIT = 50;

/**
 * Cache validator for the usage surface.
 *
 * @param ctx - Caller auth context.
 * @param projectId - Project UUID.
 * @returns Epoch-millis token and row count, matching the notes-tree shape.
 */
export async function getUsageVersion(
  ctx: AuthContext,
  projectId: string,
): Promise<{ version: string; rows: number }> {
  const [raw] = await withUserContextRead(ctx.userId, (read) => [
    usageVersionStmt(read, projectId),
  ]);
  const [row] = normalizeExecuteResult<{ version: string; rows: number }>(raw);
  return row ?? { version: "0", rows: 0 };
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

  const [totalsRaw, daysRaw, modelsRaw, sessionsRaw, contextRaw] =
    await withUserContextRead(ctx.userId, (read) => [
      usageTotalsStmt(read, projectId, since),
      usageByDayStmt(read, projectId, since),
      usageByModelStmt(read, projectId, since),
      usageBySessionStmt(read, projectId, since, USAGE_SESSION_LIMIT),
      usageProjectContextStmt(read, projectId),
    ]);

  const [totals] = normalizeExecuteResult<UsageTotals>(totalsRaw);
  const [context] = normalizeExecuteResult<UsageProjectContext>(contextRaw);
  return {
    context: context ?? { identifier: projectId, repoPath: null },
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
    bySession: normalizeExecuteResult<UsageSession>(sessionsRaw),
  };
}
