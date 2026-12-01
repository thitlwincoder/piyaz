/**
 * Colour assignments for the usage screen.
 *
 * Every value is an existing theme token, so dark and light mode both work
 * without a second palette. Categorical colours (per model) come from a fixed
 * ramp and are assigned by hash, so a model keeps its colour across reloads
 * and projects.
 */

/** Categorical ramp for model dots — theme tokens only. */
const MODEL_RAMP = [
  "var(--color-accent)",
  "var(--color-planned)",
  "var(--color-done)",
  "var(--color-relates)",
  "var(--color-progress)",
  "var(--color-note-link)",
] as const;

/**
 * Stable colour for a model slug.
 *
 * @param seed - Model name, or `${provider}/${model}`.
 * @returns A CSS colour from the categorical ramp.
 */
export function modelColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return MODEL_RAMP[Math.abs(hash) % MODEL_RAMP.length];
}

/** Tones for the headline stat tiles and the chart series. */
export const USAGE_TONE = {
  /** Total tokens — the brand accent. */
  tokens: "var(--color-accent)",
  /** Cost — green, matching the done status. */
  cost: "var(--color-done)",
  /** Cache reads — blue, matching planned/depends. */
  cache: "var(--color-planned)",
  /** Session count — violet, matching relates. */
  sessions: "var(--color-relates)",
  /** Chart: input series. */
  input: "var(--color-planned)",
  /** Chart: output series. */
  output: "var(--color-done)",
} as const;
