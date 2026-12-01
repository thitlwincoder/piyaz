import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { localDay, type UsageAdapter, type UsageRecord } from "./types";

/**
 * OpenCode's own session ledger.
 *
 * Each assistant message stores `data.tokens` (`input`, `output`, `reasoning`,
 * `cache.read`), a model and a cost, and each session records the `directory`
 * it ran in. That is everything the sync needs, so OpenCode needs no
 * cooperation from the model and no hook.
 */
const DB_PATH =
  process.env.OPENCODE_DB ??
  join(homedir(), ".local", "share", "opencode", "opencode.db");

/** One message row as it comes back from SQLite. */
interface MessageRow {
  session_id: string;
  time_created: number;
  data: string;
}

/**
 * The subset of the message payload this adapter reads.
 *
 * The model moved when the tables were renamed: `message.data` carried flat
 * `modelID`/`providerID`, `session_message.data` nests them as `model.id` and
 * `model.providerID`. Both shapes are read so a ledger spanning the rename
 * reports real model names instead of `unknown`.
 */
interface MessageData {
  modelID?: string;
  providerID?: string;
  model?: { id?: string; providerID?: string };
  cost?: number;
  tokens?: {
    input?: number;
    output?: number;
    reasoning?: number;
    cache?: { read?: number };
  };
}

/**
 * Aggregate messages per (session, local day, model). Summing at the message
 * level is what makes a per-model and per-day split possible at all; the
 * session table only carries per-session totals.
 *
 * @param rows - Message rows with a token payload.
 * @param directories - Session id to working directory.
 * @returns Normalized usage rows.
 */
function aggregate(
  rows: MessageRow[],
  directories: Map<string, { directory: string; title: string | null }>,
): UsageRecord[] {
  const buckets = new Map<string, UsageRecord>();

  for (const row of rows) {
    const session = directories.get(row.session_id);
    if (!session) continue;

    let data: MessageData;
    try {
      data = JSON.parse(row.data) as MessageData;
    } catch {
      continue;
    }

    const model = data.model?.id ?? data.modelID ?? "unknown";
    const day = localDay(row.time_created);
    const key = `${row.session_id}|${day}|${model}`;

    const bucket = buckets.get(key) ?? {
      agent: "opencode" as const,
      sessionId: row.session_id,
      directory: session.directory,
      sessionTitle: session.title,
      day,
      provider: data.model?.providerID ?? data.providerID ?? "unknown",
      model,
      inputTokens: 0,
      outputTokens: 0,
      reasoningTokens: 0,
      cacheReadTokens: 0,
      cost: null,
    };

    bucket.inputTokens += data.tokens?.input ?? 0;
    bucket.outputTokens += data.tokens?.output ?? 0;
    bucket.reasoningTokens += data.tokens?.reasoning ?? 0;
    bucket.cacheReadTokens += data.tokens?.cache?.read ?? 0;
    // Free models report 0, paid ones a float; keep the sum as a string so
    // numeric(14,6) round-trips without float drift.
    bucket.cost = `${(Number(bucket.cost ?? 0) + (data.cost ?? 0)).toFixed(6)}`;

    buckets.set(key, bucket);
  }

  return [...buckets.values()];
}

/**
 * Whether the ledger has a table.
 *
 * @param sqlite - Open database handle.
 * @param name - Table name.
 * @returns True when the table exists.
 */
function tableExists(sqlite: Database, name: string): boolean {
  return Boolean(
    sqlite
      .query("select 1 from sqlite_master where type = 'table' and name = ?")
      .get(name),
  );
}

/** OpenCode adapter. */
export const opencodeAdapter: UsageAdapter = {
  id: "opencode",
  source: () => DB_PATH,
  detect: () => existsSync(DB_PATH),

  read(): UsageRecord[] {
    const sqlite = new Database(DB_PATH, { readonly: true });
    try {
      // OpenCode renamed `session`/`message` to `session_v2`/`session_message`,
      // and the old tables stopped receiving rows in October 2026. A ledger can
      // span the rename, so read both and let the newer table win on a shared
      // id: reading only one truncates the history or doubles the totals.
      const hasSessionV2 = tableExists(sqlite, "session_v2");
      const hasSessionMessage = tableExists(sqlite, "session_message");

      const directories = new Map(
        sqlite
          .query<{ id: string; directory: string; title: string }, []>(
            hasSessionV2
              ? `select id, directory, title from session_v2
                 union all
                 select id, directory, title from session
                 where id not in (select id from session_v2)`
              : "select id, directory, title from session",
          )
          .all()
          .map((s) => [
            s.id,
            { directory: s.directory, title: s.title || null },
          ]),
      );

      const withTokens = "json_extract(data, '$.tokens') is not null";
      const rows = sqlite
        .query<MessageRow, []>(
          hasSessionMessage
            ? `select session_id, time_created, data from session_message
               where ${withTokens}
               union all
               select session_id, time_created, data from message
               where ${withTokens}
                 and id not in (select id from session_message)`
            : `select session_id, time_created, data from message
               where ${withTokens}`,
        )
        .all();

      return aggregate(rows, directories);
    } finally {
      sqlite.close();
    }
  },
};
