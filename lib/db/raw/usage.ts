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
      COALESCE(SUM(input_tokens), 0)::float8 AS input,
      COALESCE(SUM(output_tokens), 0)::float8 AS output,
      COALESCE(SUM(reasoning_tokens), 0)::float8 AS reasoning,
      COALESCE(SUM(cache_read_tokens), 0)::float8 AS "cacheRead",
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
           SUM(input_tokens)::float8 AS input,
           SUM(output_tokens)::float8 AS output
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
           SUM(input_tokens)::float8 AS input,
           SUM(output_tokens)::float8 AS output,
           SUM(cost)::float8 AS cost
    FROM public.usage_records
    WHERE project_id = ${projectId}::uuid ${sinceClause(since)}
    GROUP BY model, provider
    ORDER BY SUM(input_tokens) DESC
  `);
}

/**
 * Per-session aggregates, largest first.
 *
 * A session spans models and days (a mid-session model switch is normal), so
 * this rolls up across both and reports the span plus the distinct models
 * instead of pretending one session has one model.
 *
 * @param projectId - Project UUID.
 * @param since - Inclusive lower bound date, or null.
 * @param limit - Row cap.
 * @returns Parameterized read-only SQL.
 */
export function usageBySessionStmt(
  read: ReadConn,
  projectId: string,
  since: string | null,
  limit: number,
) {
  return read.execute(sql`
    SELECT session_id AS "sessionId",
           MAX(session_title) AS title,
           agent,
           MIN(day)::text AS "firstDay",
           MAX(day)::text AS "lastDay",
           SUM(input_tokens)::float8 AS input,
           SUM(output_tokens)::float8 AS output,
           SUM(cost)::float8 AS cost,
           string_agg(DISTINCT model, ', ' ORDER BY model) AS models
    FROM public.usage_records
    WHERE project_id = ${projectId}::uuid ${sinceClause(since)}
    GROUP BY session_id, agent
    ORDER BY SUM(input_tokens) DESC
    LIMIT ${limit}
  `);
}

/**
 * Cache validator for a project's usage surface: the newest write clock plus
 * the row count, so a sync that only rewrites equal totals still invalidates.
 *
 * @param projectId - Project UUID.
 * @returns Parameterized read-only SQL.
 */
export function usageVersionStmt(read: ReadConn, projectId: string) {
  // Epoch millis, not the timestamp text: makeEtag only accepts
  // [A-Za-z0-9._-]+, and a timestamptz string carries spaces and '+'. The
  // comment lives here, not in the SQL: the read guard requires every
  // statement to start with SELECT or WITH.
  return read.execute(sql`
    SELECT COALESCE((EXTRACT(EPOCH FROM MAX(updated_at)) * 1000)::bigint, 0)::text AS version,
           COUNT(*)::int AS rows
    FROM public.usage_records
    WHERE project_id = ${projectId}::uuid
  `);
}

/**
 * Project identity for the usage surface's empty state: the identifier and the
 * repository path attribution depends on. Reading `projects` here also proves
 * the caller can see the project at all, so a foreign id yields no row.
 *
 * @param projectId - Project UUID.
 * @returns Parameterized read-only SQL.
 */
export function usageProjectContextStmt(read: ReadConn, projectId: string) {
  return read.execute(sql`
    SELECT identifier, repo_path AS "repoPath"
    FROM public.projects
    WHERE id = ${projectId}::uuid
  `);
}
