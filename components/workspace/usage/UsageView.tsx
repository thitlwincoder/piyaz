"use client";

import { useQuery } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { Card } from "@/components/shared/Card";
import { DeferredLoadingSpinner } from "@/components/shared/DeferredLoadingSpinner";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { useQueryClient } from "@tanstack/react-query";
import { fetchProjectUsage } from "@/lib/query/queries";
import type { UsageSession } from "@/lib/data/usage";
import { USAGE_TONE, modelColor } from "./colors";

/** Recharts measures its container, so it mounts client-side only. */
const UsageChart = dynamic(
  () => import("./UsageChart").then((m) => m.UsageChart),
  { ssr: false, loading: () => <div className="h-56 w-full" /> },
);

interface UsageViewProps {
  /** @param projectId - Owning project id. */
  projectId: string;
}

/** Compact token count: 1,234 -> "1.2K", 23_927_692 -> "23.9M". */
function compact(n: number): string {
  if (n < 1000) return `${n}`;
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}K`;
  if (n < 1_000_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  return `${(n / 1_000_000_000).toFixed(2)}B`;
}

/** Cost, or an em dash when the agent reported none. */
function cost(c: number | null): string {
  return c === null ? "—" : `$${c.toFixed(2)}`;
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

/** One headline number, tinted with its series colour. */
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
        <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
      </div>
      <div
        className="mt-1 font-mono text-lg leading-none"
        style={{ color: tone }}
      >
        {value}
      </div>
      {hint ? (
        <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div>
      ) : null}
    </Card>
  );
}

/**
 * Project usage view — totals, per-model and per-day splits, and the session
 * list with cost. Data is read-only: only `usage:sync` writes it.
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

  if (isPending) return <DeferredLoadingSpinner label="Loading usage" />;
  if (isError || !data) {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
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

  const { totals, byModel, byDay, bySession } = data;

  if (totals.sessions === 0) {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <SectionHeader label="Usage" />
        <Card padded>
          <p className="text-sm">No token usage recorded yet.</p>
          <p className="mt-2 text-xs text-muted-foreground">
            Usage comes from the coding agents&apos; own session ledgers. Map
            this project&apos;s repository directory and run{" "}
            <code className="font-mono">bun run usage:sync</code>:
          </p>
          <code className="mt-2 block font-mono text-xs text-muted-foreground">
            bun run usage:sync --map=&lt;repo dir&gt;=&lt;PROJECT&gt;
          </code>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl overflow-y-auto px-6 py-8">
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
          value={cost(totals.cost)}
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

      <div className="mt-8">
        <SectionHeader label="By model" count={byModel.length} />
        <Card>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-2 font-normal">Model</th>
                <th className="px-4 py-2 text-right font-normal">In</th>
                <th className="px-4 py-2 text-right font-normal">Out</th>
                <th className="px-4 py-2 text-right font-normal">Cost</th>
              </tr>
            </thead>
            <tbody>
              {byModel.map((m) => (
                <tr
                  key={`${m.provider}/${m.model}`}
                  className="border-b border-border/40 last:border-0"
                >
                  <td className="px-4 py-2">
                    <span
                      aria-hidden="true"
                      className="mr-2 inline-block size-1.5 rounded-full align-middle"
                      style={{
                        backgroundColor: modelColor(`${m.provider}/${m.model}`),
                      }}
                    />
                    <span className="font-mono">{m.model}</span>{" "}
                    <span className="text-muted-foreground">{m.provider}</span>
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {compact(m.input)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {compact(m.output)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {cost(m.cost)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <div className="mt-8">
        <SectionHeader
          label="By day"
          count={`${Math.min(byDay.length, 30)} days`}
          trailing={
            <span className="text-[11px] text-muted-foreground">
              last 30 days · input stacked under output
            </span>
          }
        />
        <Card padded>
          <UsageChart data={byDay} days={30} />
        </Card>
      </div>

      <div className="mt-8 pb-10">
        <SectionHeader label="Sessions" count={`${bySession.length} shown`} />
        <Card>
          <ul>
            {bySession.map((s) => (
              <li
                key={`${s.agent}-${s.sessionId}`}
                className="flex items-baseline gap-3 border-b border-border/40 px-4 py-2 text-xs last:border-0"
              >
                <span className="min-w-0 flex-1 truncate">
                  {sessionLabel(s)}
                </span>
                <span className="hidden font-mono text-muted-foreground sm:block">
                  {s.firstDay}
                </span>
                <span className="hidden max-w-[14rem] truncate text-muted-foreground md:block">
                  {s.models}
                </span>
                <span className="w-16 text-right font-mono">
                  {compact(s.input)}
                </span>
                <span className="w-16 text-right font-mono text-muted-foreground">
                  {compact(s.output)}
                </span>
                <span className="w-14 text-right font-mono">
                  {cost(s.cost)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
