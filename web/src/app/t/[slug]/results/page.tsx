import { resultText } from "@/lib/resultDisplay";
import { loadPublicTournament } from "@/lib/publicTournament";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/Skeleton";

export default function PublicResultsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-5 py-12"><ListSkeleton rows={7} /></div>}>
      <ResultsContent params={params} />
    </Suspense>
  );
}

async function ResultsContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { t, results } = await loadPublicTournament(slug);

  return (
    <section className="mx-auto max-w-6xl px-5 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
            Results
          </h2>
          <p className="mt-1 font-display text-3xl font-black uppercase tracking-tight">
            {results.length} confirmed
          </p>
        </div>
        <p className="text-sm text-muted">Newest rounds last</p>
      </div>

      {results.length === 0 ? (
        <p className="mt-8 border border-line bg-surface p-5 text-sm text-muted">
          No confirmed results yet. Scores appear here once organizers confirm
          them.
        </p>
      ) : (
        <ul className="mt-8 border-t border-ink/20">
          {results.map((r) => (
            <li
              key={`${r.round}.${r.match_no}`}
              className="grid gap-1 border-b border-line py-3 sm:grid-cols-[9rem_1fr_14rem] sm:items-center sm:gap-4"
            >
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                {r.round_label}
                {r.group_label ? ` · Group ${r.group_label}` : ""}
                {r.motm_name ? ` · MoM: ${r.motm_name}` : ""}
              </span>
              <span className="flex items-center gap-3 font-medium">
                <span className="flex-1 text-right">{r.home_name}</span>
                <span className="text-sm font-semibold text-muted">v</span>
                <span className="flex-1">{r.away_name}</span>
              </span>
              <span className="font-display text-lg font-extrabold tabular-nums">
                {resultText(t.sport, {
                  outcome: r.outcome,
                  decided_by: r.decided_by,
                  home_score: r.home_score,
                  away_score: r.away_score,
                  details: r.details,
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
