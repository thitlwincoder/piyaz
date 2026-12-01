/**
 * Ingest coding-agent token usage into Piyaz, one row per
 * (project, agent, session, day, model).
 *
 * Attribution is directory-based: every adapter reports the working directory
 * its session ran in, and a project opts in by storing that directory in
 * `projects.repo_path`. Sessions whose directory matches no project are
 * reported, never guessed at, so "no data" and "unattributed" stay distinct.
 *
 * Re-running is safe: rows upsert on the table's unique key, so a second run
 * rewrites totals instead of doubling them.
 *
 *   bun run usage:sync                     # sync every detected agent
 *   bun run usage:sync --dry-run           # print totals, write nothing
 *   bun run usage:sync --map /path=PROJ    # attribute a directory, then sync
 */
import { existsSync, readFileSync } from "node:fs";
import postgres from "postgres";
import type { UsageAdapter, UsageRecord } from "./usage/types";
import { claudeCodeAdapter } from "./usage/claude";
import { codexAdapter } from "./usage/codex";
import { opencodeAdapter } from "./usage/opencode";

/** Adapters in run order. Add a new agent here and nowhere else. */
const ADAPTERS: UsageAdapter[] = [
  opencodeAdapter,
  claudeCodeAdapter,
  codexAdapter,
];

/** One project as attribution needs it. */
interface ProjectRow {
  id: string;
  identifier: string;
  repo_path: string | null;
}

/**
 * Load `.env.local` into `process.env` when the caller did not export a
 * connection string. Mirrors `drizzle.config.ts`; a CLI run has no framework
 * loading env files for it.
 */
function loadEnvLocal(): void {
  if (process.env.DATABASE_SERVICE_ROLE_URL || !existsSync(".env.local")) {
    return;
  }
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!process.env[key]) {
      process.env[key] = trimmed.slice(eq + 1).trim();
    }
  }
}

/**
 * Normalize a directory for comparison: pipelines and editors disagree about
 * trailing slashes, and nothing else about the path should be fuzzed.
 *
 * @param path - Absolute directory path.
 * @returns The path without trailing separators.
 */
function normalizeDir(path: string): string {
  return path.replace(/\/+$/, "");
}

/**
 * Sum a record set for human-readable logging.
 *
 * @param records - Rows about to be written.
 * @returns Token and row totals.
 */
function totals(records: UsageRecord[]) {
  return records.reduce(
    (acc, r) => ({
      rows: acc.rows + 1,
      input: acc.input + r.inputTokens,
      output: acc.output + r.outputTokens,
    }),
    { rows: 0, input: 0, output: 0 },
  );
}

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const maps = args
  .filter((a) => a.startsWith("--map="))
  .map((a) => a.slice("--map=".length).split("="))
  .filter((parts): parts is [string, string] => parts.length === 2);

loadEnvLocal();
const url =
  process.env.DATABASE_SERVICE_ROLE_URL ??
  process.env.DATABASE_MIGRATION_URL ??
  process.env.DATABASE_URL;
if (!url) {
  console.error(
    "DATABASE_SERVICE_ROLE_URL (or DATABASE_MIGRATION_URL / DATABASE_URL) is required.",
  );
  process.exit(1);
}

const sql = postgres(url, { max: 1 });
try {
  for (const [dir, identifier] of maps) {
    const updated = await sql`
      update public.projects set repo_path = ${normalizeDir(dir)}, updated_at = now()
      where identifier = ${identifier} returning identifier`;
    console.log(
      updated.length > 0
        ? `mapped ${normalizeDir(dir)} -> ${identifier}`
        : `no project ${identifier} (map ignored)`,
    );
  }

  const projects = await sql<ProjectRow[]>`
    select id, identifier, repo_path from public.projects where repo_path is not null`;
  const byDir = new Map(
    projects.map((p) => [normalizeDir(p.repo_path ?? ""), p]),
  );

  const records: UsageRecord[] = [];
  for (const adapter of ADAPTERS) {
    if (!adapter.detect()) {
      console.log(`${adapter.id}: no data at ${adapter.source()} (skipped)`);
      continue;
    }
    if (adapter.pending) {
      console.log(`${adapter.id}: ${adapter.pending}`);
      continue;
    }
    const rows = adapter.read();
    const t = totals(rows);
    console.log(
      `${adapter.id}: ${t.rows} buckets, ${t.input.toLocaleString()} in / ${t.output.toLocaleString()} out`,
    );
    records.push(...rows);
  }

  const attributed = records.filter((r) =>
    byDir.has(normalizeDir(r.directory)),
  );
  const unattributed = records.filter(
    (r) => !byDir.has(normalizeDir(r.directory)),
  );

  if (unattributed.length > 0) {
    const dirs = new Map<string, number>();
    for (const r of unattributed) {
      dirs.set(r.directory, (dirs.get(r.directory) ?? 0) + r.inputTokens);
    }
    console.log("\nunattributed directories (set repo_path to include them):");
    for (const [dir, input] of [...dirs].sort((a, b) => b[1] - a[1])) {
      console.log(`  ${dir}  (${input.toLocaleString()} input tokens)`);
    }
    console.log("  attribute with: bun run usage:sync --map=<dir>=<PROJECT>");
  }

  if (dryRun) {
    console.log(`\ndry run: ${attributed.length} rows would be written`);
  } else if (attributed.length > 0) {
    const rows = attributed.map((r) => ({
      project_id: byDir.get(normalizeDir(r.directory))?.id,
      agent: r.agent,
      session_id: r.sessionId,
      session_title: r.sessionTitle,
      day: r.day,
      provider: r.provider,
      model: r.model,
      input_tokens: r.inputTokens,
      output_tokens: r.outputTokens,
      reasoning_tokens: r.reasoningTokens,
      cache_read_tokens: r.cacheReadTokens,
      cost: r.cost,
    }));
    await sql`
      insert into public.usage_records ${sql(
        rows,
        "project_id",
        "agent",
        "session_id",
        "session_title",
        "day",
        "provider",
        "model",
        "input_tokens",
        "output_tokens",
        "reasoning_tokens",
        "cache_read_tokens",
        "cost",
      )}
      on conflict on constraint usage_records_key_unique do update set
        session_title = excluded.session_title,
        input_tokens = excluded.input_tokens,
        output_tokens = excluded.output_tokens,
        reasoning_tokens = excluded.reasoning_tokens,
        cache_read_tokens = excluded.cache_read_tokens,
        cost = excluded.cost,
        updated_at = now()`;
    console.log(`\nwrote ${rows.length} usage rows`);
  } else {
    console.log("\nnothing to write");
  }
} finally {
  await sql.end();
}
