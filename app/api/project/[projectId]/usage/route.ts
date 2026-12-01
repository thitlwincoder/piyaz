import { getProjectUsage, getUsageVersion } from "@/lib/data/usage";
import { getAuthContext } from "@/lib/auth/context";
import { ForbiddenError } from "@/lib/auth/authorization";
import { conditionalRespond, etagMatches } from "@/lib/api/conditional";
import { internalError } from "@/lib/api/error";
import { error } from "@/lib/api/response";
import { consentGateResponse } from "@/lib/auth/consent";

/**
 * Conditional handler for `GET` and `HEAD` on a project's ingested usage.
 *
 * The validator is `${newestUpdatedAt}-${rowCount}`: usage only changes when
 * `usage:sync` writes, so a page reload between syncs answers 304 instead of
 * re-shipping the whole report. The payload carries totals, per-day and
 * per-model splits, and the per-session list (largest first, capped by the
 * read path).
 *
 * @param req - Incoming request.
 * @param projectId - Project UUID from the route params.
 * @returns 200, 304, 401, 404, or 500.
 */
async function handle(req: Request, projectId: string): Promise<Response> {
  let ctx;
  try {
    ctx = await getAuthContext();
  } catch {
    return error("Unauthorized", 401);
  }

  const gate = await consentGateResponse(ctx.userId);
  if (gate) return gate;

  try {
    const version = await getUsageVersion(ctx, projectId);
    const token = `${version.version}-${version.rows}`;

    if (req.method === "HEAD" || etagMatches(req, token)) {
      return conditionalRespond(req, null, token);
    }

    const usage = await getProjectUsage(ctx, projectId);
    return conditionalRespond(req, usage, token);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return error("Project not found", 404);
    }
    return internalError("usage", err);
  }
}

/**
 * GET handler: returns the project's usage report.
 * @param req - Incoming request.
 * @param params - Route params with projectId.
 * @returns JSON or conditional response.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const { projectId } = await params;
  return handle(req, projectId);
}

/**
 * HEAD handler: same auth + 304 logic as GET, never returns a body.
 * @param req - Incoming request.
 * @param params - Route params with projectId.
 * @returns Empty response with `ETag` header.
 */
export async function HEAD(
  req: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const { projectId } = await params;
  return handle(req, projectId);
}
