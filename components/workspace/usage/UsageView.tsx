"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { Card } from "@/components/shared/Card";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { skeletonVars } from "@/components/shared/skeleton";
import { fetchProjectUsage } from "@/lib/query/queries";
import type { UsageSession } from "@/lib/data/usage";
import { UsageCalendar } from "./UsageCalendar";
import { USAGE_TONE } from "./colors";
import { compact, formatCost } from "./format";

/** Recharts measures its container, so it mounts client-side only. */
const UsageModelChart = dynamic(
  () => import("./UsageModelChart").then((m) => m.UsageModelChart),
  { ssr: false, loading: () => <div className="h-36 w-full" /> },
);

interface UsageViewProps {
  /** @param projectId - Owning project id. */
  projectId: string;
}

/** One headline number, tinted through its dot and label only. */
function Stat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone: string;
}) {
  return (
    <Card padded className="min-w-0 flex-1">
      <div className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="size-1.5 rounded-full"
          style={{ backgroundColor: tone }}
        />
        <span
          className="text-[11px] uppercase tracking-wide"
          style={{ color: tone }}
        >
          {label}
        </span>
      </div>
      <div className="mt-1 font-mono text-lg leading-none tabular-nums">
        {value}
      </div>
      {hint ? (
        <div className="mt-1 text-[11px] tabular-nums text-muted-foreground">
          {hint}
        </div>
      ) : null}
    </Card>
  );
}

/**
 * Session identity: the agent's title when it stored one, otherwise the id.
 *
 * @param session - Session aggregate row.
 * @returns Display label for the session.
 */
function sessionLabel(session: UsageSession): string {
  return (
    session.title ?? `${session.agent} · ${session.sessionId.slice(0, 14)}`
  );
}

/**
 * Day or day span, e.g. `Oct 19` or `Oct 15–19`.
 *
 * @param first - First recorded day (`YYYY-MM-DD`).
 * @param last - Last recorded day.
 * @returns Compact label.
 */
function daySpan(first: string, last: string): string {
  const short = (d: string) => {
    const [, m, day] = d.split("-");
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    return `${months[Number(m) - 1]} ${Number(day)}`;
  };
  return first === last
    ? short(first)
    : `${short(first)}–${Number(last.slice(8))}`;
}

/** Loading placeholders sized like the real cards, so the page does not jump. */
function UsageSkeleton() {
  return (
    <div className="w-full px-6 py-8">
      <div className="skeleton-bar mb-3 h-3 w-24" />
      <div className="flex flex-wrap gap-3">
        {[0, 1, 2, 3].map((i) => (
          <Card key={i} padded className="min-w-0 flex-1">
            <div
              className="skeleton-bar h-2.5 w-16"
              style={skeletonVars({ "--skeleton-delay": `${i * 60}ms` })}
            />
            <div className="skeleton-bar mt-2 h-5 w-24" />
          </Card>
        ))}
      </div>
      <div className="mt-8 grid gap-3 lg:grid-cols-[minmax(300px,0.9fr)_minmax(0,1.4fr)]">
        <Card padded>
          <div className="skeleton-bar mb-3 h-3 w-20" />
          <div className="skeleton-bar h-36 w-full" />
        </Card>
        <Card padded>
          <div className="skeleton-bar mb-3 h-3 w-20" />
          <div className="skeleton-bar h-36 w-full" />
        </Card>
      </div>
      <Card className="mt-8">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="border-b border-border/40 px-4 py-2.5 last:border-0"
          >
            <div className="skeleton-bar h-3 w-2/3" />
          </div>
        ))}
      </Card>
    </div>
  );
}

/**
 * Project usage view — totals, per-model share, a daily heatmap, and the
 * session list. Read-only: only `usage:sync` writes the underlying rows.
 *
 * @param props - Project id.
 * @returns Usage dashboard.
 */
export function UsageView({ projectId }: UsageViewProps) {
  const qc = useQueryClient();
  const { data, isPending, isError, error } = useQuery({
    queryKey: ["projects", projectId, "usage"],
    queryFn: fetchProjectUsage(qc, projectId),
  });

  if (isPending) return <UsageSkeleton />;
  if (isError || !data) {
    return (
      <div className="w-full px-6 py-10">
        <SectionHeader label="Usage" />
        <Card padded>
          <p className="text-sm">Couldn&apos;t load usage.</p>
          <p className="mt-2 font-mono text-xs text-muted-foreground">
            {error instanceof Error ? error.message : "Unknown error"}
          </p>
        </Card>
      </div>
    );
  }

  const { totals, byModel, byDay, bySession, context } = data;

  if (totals.sessions === 0) {
    return (
      <div className="w-full px-6 py-10">
        <SectionHeader label="Usage" />
        <Card padded>
          {context.repoPath === null ? (
            <>
              <p className="text-sm">
                {context.identifier} isn&apos;t mapped to a repository yet.
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Usage comes from the coding agents&apos; own session ledgers and
                is attributed by working directory. Map one, then sync:
              </p>
              <code className="mt-2 block font-mono text-xs text-muted-foreground">
                bun run usage:sync --map=&lt;repo dir&gt;={context.identifier}
              </code>
            </>
          ) : (
            <>
              <p className="text-sm">
                No sessions recorded for this project yet.
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Mapped to <code className="font-mono">{context.repoPath}</code>.
                Run the sync after working in that directory:
              </p>
              <code className="mt-2 block font-mono text-xs text-muted-foreground">
                bun run usage:sync
              </code>
            </>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="w-full overflow-y-auto px-6 py-8">
      <SectionHeader
        label="Usage"
        count={`${totals.sessions} sessions`}
        trailing={
          <span className="text-[11px] text-muted-foreground">
            from agent session ledgers · refreshed by usage:sync
          </span>
        }
      />

      <div className="flex flex-wrap gap-3">
        <Stat
          label="Tokens"
          value={compact(totals.input + totals.output)}
          hint={`${compact(totals.input)} in · ${compact(totals.output)} out`}
          tone={USAGE_TONE.tokens}
        />
        <Stat
          label="Cost"
          value={formatCost(totals.cost)}
          hint={totals.cost === null ? "not reported" : "reported by agent"}
          tone={USAGE_TONE.cost}
        />
        <Stat
          label="Cache read"
          value={compact(totals.cacheRead)}
          hint={`${compact(totals.reasoning)} reasoning`}
          tone={USAGE_TONE.cache}
        />
        <Stat
          label="Sessions"
          value={`${totals.sessions}`}
          hint={`${totals.models} models`}
          tone={USAGE_TONE.sessions}
        />
      </div>

      <div className="mt-8 grid gap-3 lg:grid-cols-[minmax(300px,0.9fr)_minmax(0,1.4fr)]">
        <Card padded>
          <SectionHeader label="By model" count={byModel.length} />
          <UsageModelChart data={byModel} />
        </Card>

        <Card padded>
          <SectionHeader
            label="By day"
            count={`${byDay.length} days`}
            trailing={
              <span className="text-[11px] text-muted-foreground">
                26 weeks
              </span>
            }
          />
          <UsageCalendar data={byDay} weeks={26} />
        </Card>
      </div>

      <div className="mt-8 pb-10">
        <SectionHeader label="Sessions" count={`${bySession.length} shown`} />
        <Card>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-2 font-normal">Session</th>
                <th className="hidden px-3 py-2 font-normal sm:table-cell">
                  Agent
                </th>
                <th className="px-3 py-2 font-normal">Day</th>
                <th className="hidden px-3 py-2 font-normal md:table-cell">
                  Models
                </th>
                <th className="px-3 py-2 text-right font-normal">In</th>
                <th className="px-3 py-2 text-right font-normal">Out</th>
                <th className="px-4 py-2 text-right font-normal">Cost</th>
              </tr>
            </thead>
            <tbody>
              {bySession.map((s) => (
                <tr
                  key={`${s.agent}-${s.sessionId}`}
                  className="border-b border-border/40 transition-colors last:border-0 hover:bg-surface-hover"
                >
                  <td className="max-w-0 px-4 py-2">
                    <span className="block truncate">{sessionLabel(s)}</span>
                  </td>
                  <td className="hidden px-3 py-2 sm:table-cell">
                    <span className="inline-flex h-5 items-center rounded-md border border-border-strong bg-surface px-1.5 text-[10px] text-text-secondary">
                      {s.agent}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                    {daySpan(s.firstDay, s.lastDay)}
                  </td>
                  <td className="hidden max-w-[12rem] truncate px-3 py-2 text-muted-foreground md:table-cell">
                    {s.models}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {compact(s.input)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-muted-foreground">
                    {compact(s.output)}
                  </td>
                  <td
                    className="px-4 py-2 text-right font-mono tabular-nums"
                    style={{
                      color:
                        s.cost === null || s.cost === 0
                          ? undefined
                          : USAGE_TONE.cost,
                    }}
                  >
                    {formatCost(s.cost)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}
