import { sql, type SQL } from "drizzle-orm";
import { type ReadConn } from "@/lib/db/raw";

/**
 * The `since` bound appears three times per statement, so it is built once
 * here: null means "no lower bound", anything else is cast to date in the
 * query. Casting in SQL keeps the parameter a plain string.
 */
function sinceClause(since: string | null): SQL {
  return sql`AND (${since}::date IS NULL OR day >= ${since}::date)`;
}

/**
 * Rolled-up totals for one project's usage.
 *
 * `SUM(cost)` is nullable on purpose: an all-null cost column (an agent that
 * reports no cost) must stay distinguishable from "cost 0.00".
 *
 * @param projectId - Project UUID (caller already access-checked).
 * @param since - Inclusive lower bound date, or null for all rows.
 * @returns Parameterized read-only SQL.
 */
export function usageTotalsStmt(
  read: ReadConn,
  projectId: string,
  since: string | null,
) {
  return read.execute(sql`
    SELECT
      COALESCE(SUM(input_tokens), 0)::int AS input,
      COALESCE(SUM(output_tokens), 0)::int AS output,
      COALESCE(SUM(reasoning_tokens), 0)::int AS reasoning,
      COALESCE(SUM(cache_read_tokens), 0)::int AS "cacheRead",
      SUM(cost)::float8 AS cost,
      COUNT(DISTINCT session_id)::int AS sessions,
      COUNT(DISTINCT model)::int AS models
    FROM public.usage_records
    WHERE project_id = ${projectId}::uuid ${sinceClause(since)}
  `);
}

/**
 * Per-day token totals, newest day first.
 *
 * @param projectId - Project UUID.
 * @param since - Inclusive lower bound date, or null.
 * @returns Parameterized read-only SQL.
 */
export function usageByDayStmt(
  read: ReadConn,
  projectId: string,
  since: string | null,
) {
  return read.execute(sql`
    SELECT day::text AS day,
           SUM(input_tokens)::int AS input,
           SUM(output_tokens)::int AS output
    FROM public.usage_records
    WHERE project_id = ${projectId}::uuid ${sinceClause(since)}
    GROUP BY day
    ORDER BY day DESC
  `);
}

/**
 * Per-model token totals, largest input first.
 *
 * @param projectId - Project UUID.
 * @param since - Inclusive lower bound date, or null.
 * @returns Parameterized read-only SQL.
 */
export function usageByModelStmt(
  read: ReadConn,
  projectId: string,
  since: string | null,
) {
  return read.execute(sql`
    SELECT model, provider,
           SUM(input_tokens)::int AS input,
           SUM(output_tokens)::int AS output,
           SUM(cost)::float8 AS cost
    FROM public.usage_records
    WHERE project_id = ${projectId}::uuid ${sinceClause(since)}
    GROUP BY model, provider
    ORDER BY SUM(input_tokens) DESC
  `);
}
