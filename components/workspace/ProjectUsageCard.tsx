import type { ProjectUsage } from "@/lib/data/usage";

interface ProjectUsageCardProps {
  /** @param usage - Totals plus per-day and per-model breakdowns. */
  usage: ProjectUsage;
  /** @param identifier - Project identifier for the empty-state copy. */
  identifier: string;
}

/**
 * Compact token/cost summary for a project.
 *
 * Server-rendered on purpose: the numbers come from `usage_records`, which
 * only the local sync writes, so there is nothing to poll or mutate from the
 * client.
 *
 * @param props - Usage report and project identifier.
 * @returns Usage card, or a one-line hint when the project has no rows.
 */
export function ProjectUsageCard({ usage, identifier }: ProjectUsageCardProps) {
  const { totals, byDay, byModel } = usage;
  const n = (v: number) => v.toLocaleString("en-US");
  const cost = totals.cost === null ? "—" : `$${totals.cost.toFixed(2)}`;

  if (totals.sessions === 0) {
    return (
      <p className="border-b border-border/60 px-4 py-2 text-xs text-muted-foreground">
        No token usage recorded for {identifier} yet — run{" "}
        <code className="font-mono">bun run usage:sync</code> with this
        project&apos;s repo path mapped.
      </p>
    );
  }

  const peak = Math.max(...byDay.map((d) => d.input + d.output), 1);
  const recent = byDay.slice(0, 14).reverse();

  return (
    <section className="border-b border-border/60 px-4 py-2">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs">
        <span className="font-medium">Tokens</span>
        <span title="input / output / reasoning / cache-read">
          {n(totals.input)} in · {n(totals.output)} out · {n(totals.reasoning)}{" "}
          reasoning · {n(totals.cacheRead)} cached
        </span>
        <span title="Cost reported by the agent; an em dash means none was reported">
          {cost}
        </span>
        <span className="text-muted-foreground">
          {totals.sessions} sessions · {totals.models} models
        </span>
      </div>
      <div className="mt-1 flex items-end gap-1" aria-hidden="true">
        {recent.map((d) => (
          <div
            key={d.day}
            title={`${d.day}: ${n(d.input)} in / ${n(d.output)} out`}
            className="w-2 rounded-t bg-primary/40"
            style={{
              height: `${Math.max(2, Math.round(((d.input + d.output) / peak) * 20))}px`,
            }}
          />
        ))}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-muted-foreground">
        {byModel.slice(0, 4).map((m) => (
          <span key={`${m.provider}/${m.model}`}>
            {m.model}: {n(m.input)} in / {n(m.output)} out
          </span>
        ))}
      </div>
    </section>
  );
}
