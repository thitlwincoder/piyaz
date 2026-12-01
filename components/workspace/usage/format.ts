/** Shared number formatting for the usage screen. */

/**
 * Compact token count: 1_234 → "1.2K", 23_927_692 → "23.9M".
 *
 * @param n - Token count.
 * @returns Short human string.
 */
export function compact(n: number): string {
  if (n < 1000) return `${n}`;
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}K`;
  if (n < 1_000_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  return `${(n / 1_000_000_000).toFixed(2)}B`;
}

/**
 * Cost, or an em dash when the agent reported none.
 *
 * @param c - Cost in dollars, or null.
 * @returns Dollar string or em dash.
 */
export function formatCost(c: number | null): string {
  return c === null ? "—" : `$${c.toFixed(2)}`;
}
