import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { UsageAdapter, UsageRecord } from "./types";

/**
 * Codex writes one rollout file per session under
 * `~/.codex/sessions/YYYY/MM/DD/rollout-<timestamp>-<id>.jsonl`. Events of
 * type `token_count` carry a cumulative `total_token_usage`
 * (`input_tokens`, `output_tokens`, `reasoning_output_tokens`,
 * `cached_input_tokens`), and events carry the session `cwd` and, on model
 * changes, the active model slug.
 *
 * Adapter is wired but not parsed: this install has no `sessions/` directory
 * and its `logs_2.sqlite` has no token columns, so there is no sample to
 * develop against. Adding it means taking the last `token_count` event per
 * session (the totals are cumulative, so summing every event double counts),
 * splitting by day at the event timestamps, and emitting
 * `cost: null` — Codex does not report cost.
 */
const SESSIONS_DIR = join(homedir(), ".codex", "sessions");

/** Codex adapter (format documented, parser pending). */
export const codexAdapter: UsageAdapter = {
  id: "codex",
  source: () => SESSIONS_DIR,
  detect: () => existsSync(SESSIONS_DIR),
  pending:
    "rollouts under ~/.codex/sessions/**/rollout-*.jsonl carry cumulative token_count events; not parsed yet",
  read(): UsageRecord[] {
    return [];
  },
};
