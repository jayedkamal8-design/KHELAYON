import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { StandingsView } from "@/components/StandingsView";
import { computeStandings, type StandingResult } from "@/lib/standings";
import { resultText } from "@/lib/resultDisplay";
import {
  TOURNAMENT_COLUMNS,
  formatDate,
  formatFee,
  formatInfo,
  participantLabel,
  sportInfo,
  type Tournament,
} from "@/lib/tournamentMeta";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-line py-3">
      <dt className="text-[11px] font-semibold uppercase tracking-widest text-muted">
        {label}
      </dt>
      <dd className="mt-1 whitespace-pre-line">{value}</dd>
    </div>
  );
}

async function PublicTournament({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!SLUG.test(slug) || slug.length > 80) notFound();

  const supabase = await createClient();
  // Only PUBLISHED tournaments are ever shown here, even to their owner.
  const { data, error } = await supabase
    .from("tournaments")
    .select(TOURNAMENT_COLUMNS)
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  if (error) throw new Error("Could not load tournament");
  if (!data) notFound();
  const t = data as unknown as Tournament;
  const sport = sportInfo(t.sport);

  const { data: fixtureData } = await supabase.rpc("public_fixtures", { p_slug: slug });
  const fixtures = (fixtureData ?? []) as {
    round: number;
    match_no: number;
    round_label: string;
    home_name: string;
    away_name: string;
    status: string;
    match_id: string;
  }[];
  const liveMatches = fixtures.filter((f) => f.status === "live");
  const { data: resultData } = await supabase.rpc("public_results", { p_slug: slug });
  const published = (resultData ?? []) as {
    round: number;
    match_no: number;
    round_label: string;
    home_name: string;
    away_name: string;
    outcome: string;
    decided_by: string;
    home_score: number | null;
    away_score: number | null;
    details: Record<string, unknown> | null;
    motm_name: string | null;
  }[];

  // League table for round-robin tournaments, built from fixtures + confirmed results.
  const teamNames = new Set<string>();
  for (const f of fixtures) {
    if (f.home_name !== "To be decided") teamNames.add(f.home_name);
    if (f.away_name !== "To be decided") teamNames.add(f.away_name);
  }
  const standingResults: StandingResult[] = published.map((r) => ({
    homeKey: r.home_name,
    awayKey: r.away_name,
    outcome: r.outcome,
    homeScore: r.home_score,
    awayScore: r.away_score,
    decidedBy: r.decided_by,
    details: r.details,
  }));
  const standings =
    t.format === "round_robin" && teamNames.size > 0
      ? computeStandings(
          t.sport,
          [...teamNames].map((n) => ({ key: n, name: n })),
          standingResults
        )
      : [];

  const rounds = new Map<number, { label: string; items: typeof fixtures }>();
  for (const f of fixtures) {
    const r = rounds.get(f.round) ?? { label: f.round_label, items: [] };
    r.items.push(f);
    rounds.set(f.round, r);
  }

  return (
    <>
      <title>{`${t.name} | Khelayon`}</title>
      <section className="bg-night text-white">
        <div className="mx-auto max-w-6xl px-5 py-14 lg:py-20">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-white/70">
            <span aria-hidden className={`h-2.5 w-2.5 ${sport?.dot ?? "bg-muted"}`} />
            {sport?.label ?? t.sport} · {formatInfo(t.format)?.label ?? t.format}
          </p>
          <h1 className="mt-3 font-display text-5xl font-black uppercase leading-[0.95] tracking-tight sm:text-7xl">
            {t.name}
          </h1>
          {t.description && (
            <p className="mt-6 max-w-2xl whitespace-pre-line text-lg text-white/80">
              {t.description}
            </p>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-12">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
          Tournament details
        </h2>
        <dl className="mt-2 grid border-t border-ink/20 sm:grid-cols-2 sm:gap-x-10">
          <Fact label="Participants" value={participantLabel(t.participant_type)} />
          <Fact label="Starts" value={formatDate(t.start_date)} />
          <Fact label="Ends" value={formatDate(t.end_date)} />
          <Fact label="Registration closes" value={formatDate(t.registration_deadline)} />
          <Fact label="Entry fee" value={formatFee(t.entry_fee, t.entry_fee_currency)} />
          <Fact label="Fee notes" value={t.entry_fee_notes ?? "Not set"} />
          <Fact label="Venue" value={t.venue_notes ?? "Not set"} />
        </dl>

        {rounds.size > 0 && (
          <div className="mt-12">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
              Fixtures
            </h2>
            <div className="mt-4 space-y-8">
              {[...rounds.entries()].map(([round, r]) => (
                <section key={round} aria-label={r.label}>
                  <h3 className="font-display text-xl font-extrabold uppercase tracking-wide">
                    {r.label}
                  </h3>
                  <ul className="mt-2 border-t border-ink/20">
                    {r.items.map((f) => (
                      <li
                        key={`${f.round}.${f.match_no}`}
                        className="flex items-center gap-3 border-b border-line py-3 font-medium"
                      >
                        <span className="flex-1 text-right">{f.home_name}</span>
                        <span className="text-sm font-semibold text-muted">v</span>
                        <span className="flex-1">{f.away_name}</span>
                        {f.status === "live" && (
                          <Link
                            href={`/t/${slug}/live/${f.match_id}`}
                            className="text-xs font-bold uppercase tracking-wider underline"
                          >
                            Live
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        )}

        {liveMatches.length > 0 && (
          <div className="mt-12">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
              Live now
            </h2>
            <ul className="mt-4 border-t border-ink/20">
              {liveMatches.map((f) => (
                <li key={f.match_id} className="border-b border-line">
                  <Link
                    href={`/t/${slug}/live/${f.match_id}`}
                    className="flex items-center gap-3 py-3 font-medium hover:bg-surface"
                  >
                    <span className="flex-1 text-right">{f.home_name}</span>
                    <span className="text-sm font-semibold text-muted">v</span>
                    <span className="flex-1">{f.away_name}</span>
                    <span className="rounded-sm bg-accent px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-ink">
                      Watch live
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {standings.length > 0 && (
          <div className="mt-12">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
              Standings
            </h2>
            <div className="mt-4">
              <StandingsView sport={t.sport} rows={standings} />
            </div>
          </div>
        )}

        {published.length > 0 && (
          <div className="mt-12">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
              Results
            </h2>
            <ul className="mt-4 border-t border-ink/20">
              {published.map((r) => (
                <li
                  key={`${r.round}.${r.match_no}`}
                  className="grid gap-1 border-b border-line py-3 sm:grid-cols-[8rem_1fr_14rem] sm:items-center sm:gap-4"
                >
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                    {r.round_label}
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
          </div>
        )}

        <p className="mt-10 max-w-xl border border-line bg-surface p-5 text-sm text-muted">
          Online registration and match times are not available on
          Khelayon yet. Contact the organizer for entry details.
        </p>
      </section>
    </>
  );
}

export default function PublicTournamentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <>
      <SiteHeader />
      <main>
        <Suspense fallback={<p className="px-5 py-12 text-muted">Loading...</p>}>
          <PublicTournament params={params} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
