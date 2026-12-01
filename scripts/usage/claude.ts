import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { UsageAdapter, UsageRecord } from "./types";

/**
 * Claude Code keeps one JSONL transcript per session under
 * `~/.claude/projects/<encoded-cwd>/<session-id>.jsonl`, where the directory
 * name is the working directory with `/` replaced by `-`
 * (`-Users-thitlwin-Projects-momiyuri`). Every assistant line carries
 * `message.model` and `message.usage`
 * (`input_tokens`, `output_tokens`, `cache_creation_input_tokens`,
 * `cache_read_input_tokens`), and each line carries `cwd` and `timestamp`.
 *
 * Adapter is wired but not parsed: this machine has no `projects/` directory
 * to develop against, so a parser here would ship untested. Adding it means
 * mapping each line into a {@link UsageRecord} with `agent: "claude-code"`,
 * `day` from `timestamp` via `localDay`, and `cost: null`.
 */
const PROJECTS_DIR = join(homedir(), ".claude", "projects");

/** Claude Code adapter (format documented, parser pending). */
export const claudeCodeAdapter: UsageAdapter = {
  id: "claude-code",
  source: () => PROJECTS_DIR,
  detect: () => existsSync(PROJECTS_DIR),
  pending:
    "transcripts under ~/.claude/projects/<encoded-cwd>/*.jsonl carry message.usage; not parsed yet",
  read(): UsageRecord[] {
    return [];
  },
};
