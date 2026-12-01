/**
 * `piyaz_usage` handler: read the token and cost usage ingested for a project
 * by `bun run usage:sync`.
 */

import type { AuthContext } from "@/lib/auth/context";
import { assertProjectAccess } from "@/lib/auth/authorization";
import { getProjectUsage } from "@/lib/data/usage";
import { formatProjectUsage } from "@/lib/graph/format-responses";
import {
  fail,
  ok,
  requireProjectId,
  translateError,
  type ToolResult,
} from "@/lib/graph/tools/shared";

/** Params for piyaz_usage. */
export type UsageParams = {
  project?: string;
  since?: string;
};

/**
 * Handle piyaz_usage. Read-only: usage rows are written by the sync, never by
 * an agent, so a project's numbers cannot be inflated from a chat session.
 *
 * @param p - Validated usage params.
 * @param ctx - Resolved auth context.
 * @returns Tool result with totals, per-day and per-model breakdowns.
 */
export async function handleUsage(
  p: UsageParams,
  ctx: AuthContext,
): Promise<ToolResult> {
  try {
    if (!p.project) {
      return fail(
        "Pass project ('GSP' or UUID). Usage is per project; pass since='<ISO instant>' to bound it.",
      );
    }
    if (p.since !== undefined && Number.isNaN(new Date(p.since).getTime())) {
      return fail(
        `since '${p.since}' is not a valid date. Pass an ISO instant like 2026-07-03T10:00:00Z.`,
      );
    }
    const projectId = await requireProjectId(ctx, p.project);
    await assertProjectAccess(projectId, ctx);
    const usage = await getProjectUsage(ctx, projectId, { since: p.since });
    return ok(formatProjectUsage(p.project, usage));
  } catch (err) {
    return translateError(err);
  }
}
