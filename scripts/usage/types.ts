import type { UsageAgent } from "@/lib/types";

/**
 * One normalized usage row. Every adapter emits this shape, so storage,
 * attribution and reporting never branch on which agent produced a number
 * beyond the `agent` column itself.
 */
export interface UsageRecord {
  /** Which agent reported the usage. */
  agent: UsageAgent;
  /** Agent-native session id; unique per agent, not globally. */
  sessionId: string;
  /** Working directory the session ran in; attribution maps it to a project. */
  directory: string;
  /** Human title the agent gave the session, when it stores one. */
  sessionTitle: string | null;
  /** Local calendar day, `YYYY-MM-DD`. */
  day: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cacheReadTokens: number;
  /** `null` when the agent does not report cost — never invented. */
  cost: string | null;
}

/**
 * A coding agent whose local session data can be read.
 *
 * Adding an agent is one file plus one line in `scripts/usage-sync.ts`:
 * implement `detect()` for its data directory and `read()` to normalize into
 * {@link UsageRecord}. Nothing downstream changes.
 */
export interface UsageAdapter {
  /** Identifier written to `usage_records.agent`. */
  id: UsageAgent;
  /** Where the agent keeps its data, for the skip message. */
  source(): string;
  /** False when this machine has no data for the agent. */
  detect(): boolean;
  /**
   * Set when the agent's data format is documented but not parsed yet. The
   * sync reports it instead of silently returning zero rows, so a missing
   * parser is never mistaken for a quiet week.
   */
  pending?: string;
  /** Normalized rows; empty when present but unreadable. */
  read(): UsageRecord[];
}

/**
 * Fold a millisecond timestamp into the local calendar day.
 *
 * Local, not UTC: an evening session belongs to that evening, not to the
 * following day in UTC.
 *
 * @param ms - Epoch milliseconds.
 * @returns `YYYY-MM-DD` in the host's timezone.
 */
export function localDay(ms: number): string {
  const d = new Date(ms);
  const month = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}
