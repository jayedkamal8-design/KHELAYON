import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN } from "@/lib/formState";
import { ButtonLink } from "@/components/Button";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { StandingsView } from "@/components/StandingsView";
import { ENTRY_SELECT, entryName, type EntryRow } from "@/lib/entryMeta";
import { SAVED_MATCH_COLUMNS, type SavedMatch } from "@/lib/fixtureDisplay";
import { computeStandings, TIE_BREAKERS, type StandingResult } from "@/lib/standings";
import { Loading } from "@/components/Loading";
import { supabaseLoadError } from "@/lib/logSupabaseError";

const TIE_TEXT: Record<string, string> = {
  points: "points",
  wins: "most wins",
  diff: "goal or game difference",
  scoreFor: "goals scored",
  pointDiff: "rally point difference",
};

type ResultRow = {
  match_id: string;
  outcome: string;
  decided_by: string;
  home_score: number | null;
  away_score: number | null;
  details: Record<string, unknown> | null;
};

async function StandingsLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const supabase = await createClient();
  const t = await getOwnTournament(supabase, id);
  if (!t) notFound();

  const back = (
    <Link href={`/dashboard/tournaments/${t.id}`} className="text-sm font-semibold underline">
      Back to {t.name}
    </Link>
  );

  if (t.format !== "round_robin" && t.format !== "groups") {
    return (
      <div className="space-y-8">
        <header>
          {back}
          <h1 className="mt-3 font-display text-5xl font-black uppercase tracking-tight">Standings</h1>
        </header>
        <EmptyState
          title="No league table for a knockout"
          text="Standings apply to round-robin and group tournaments. In a pure knockout, progress is shown in the fixtures."
          action={
            <ButtonLink href={`/dashboard/tournaments/${t.id}/fixtures`} variant="accent">
              View fixtures
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const { data: matchData, error: matchError } = await supabase
    .from("matches")
    .select(SAVED_MATCH_COLUMNS)
    .eq("tournament_id", id);
  if (matchError) throw supabaseLoadError("dashboard.standings.otloadfixtures", matchError, "Could not load fixtures");
  const allMatches = (matchData ?? []) as unknown as SavedMatch[];
  // Group stage: only group matches feed the tables; the knockout is shown
  // in the fixtures.
  const matches =
    t.format === "groups"
      ? allMatches.filter((m) => m.group_label !== null)
      : allMatches;

  const { data: entryData, error: entryError } = await supabase
    .from("entries")
    .select(ENTRY_SELECT)
    .eq("tournament_id", id);
  if (entryError) throw supabaseLoadError("dashboard.standings.notloadentries", entryError, "Could not load entries");
  const nameById = new Map(
    ((entryData ?? []) as unknown as EntryRow[]).map((e) => [e.id, entryName(e)])
  );

  if (matches.length === 0) {
    return (
      <div className="space-y-8">
        <header>
          {back}
          <h1 className="mt-3 font-display text-5xl font-black uppercase tracking-tight">Standings</h1>
        </header>
        <EmptyState
          title="No fixtures yet"
          text="The table appears once fixtures exist and results are confirmed."
          action={
            <ButtonLink href={`/dashboard/tournaments/${t.id}/fixtures`} variant="accent">
              Generate fixtures
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const keys = new Set<string>();
  for (const m of matches) {
    if (m.home_entry_id) keys.add(m.home_entry_id);
    if (m.away_entry_id) keys.add(m.away_entry_id);
  }
  const competitors = [...keys].map((k) => ({ key: k, name: nameById.get(k) ?? "Unknown entry" }));

  const { data: resultData, error: resultError } = await supabase
    .from("match_results")
    .select("match_id, outcome, decided_by, home_score, away_score, details")
    .in(
      "match_id",
      matches.map((m) => m.id)
    )
    .not("confirmed_at", "is", null);
  if (resultError) throw supabaseLoadError("dashboard.standings.notloadresults", resultError, "Could not load results");
  const matchById = new Map(matches.map((m) => [m.id, m]));
  const results: (StandingResult & { group: string | null })[] = [];
  for (const r of (resultData ?? []) as unknown as ResultRow[]) {
    const m = matchById.get(r.match_id);
    if (!m || !m.home_entry_id || !m.away_entry_id) continue;
    results.push({
      homeKey: m.home_entry_id,
      awayKey: m.away_entry_id,
      outcome: r.outcome,
      homeScore: r.home_score,
      awayScore: r.away_score,
      decidedBy: r.decided_by,
      details: r.details,
      group: m.group_label,
    });
  }

  const order = (TIE_BREAKERS[t.sport] ?? []).map((k) => TIE_TEXT[k]).join(", then ");

  // One table for a league; one table per group for a group stage.
  const tables: { label: string | null; rows: ReturnType<typeof computeStandings> }[] =
    t.format === "groups"
      ? [...new Set(matches.map((m) => m.group_label as string))]
          .sort()
          .map((g) => {
            const gMatches = matches.filter((m) => m.group_label === g);
            const gKeys = new Set<string>();
            for (const m of gMatches) {
              if (m.home_entry_id) gKeys.add(m.home_entry_id);
              if (m.away_entry_id) gKeys.add(m.away_entry_id);
            }
            const gCompetitors = [...gKeys].map((k) => ({
              key: k,
              name: nameById.get(k) ?? "Unknown entry",
            }));
            const gResults = results.filter((r) => r.group === g);
            return { label: `Group ${g}`, rows: computeStandings(t.sport, gCompetitors, gResults) };
          })
      : [{ label: null, rows: computeStandings(t.sport, competitors, results) }];

  return (
    <div className="space-y-8">
      <header>
        {back}
        <p className="mt-3 text-xs font-semibold uppercase tracking-widest text-muted">
          {results.length} of {matches.length} matches confirmed
        </p>
        <h1 className="mt-1 font-display text-5xl font-black uppercase tracking-tight">Standings</h1>
      </header>
      {tables.map((table) =>
        table.label ? (
          <section key={table.label} aria-label={table.label} className="space-y-3">
            <h2 className="font-display text-xl font-extrabold uppercase tracking-wide">
              {table.label}
            </h2>
            <StandingsView sport={t.sport} rows={table.rows} />
          </section>
        ) : (
          <StandingsView key="league" sport={t.sport} rows={table.rows} />
        )
      )}
      <p className="max-w-2xl text-xs text-muted">
        Calculated from confirmed results only, so the table always matches the scores.
        Ranked by {order}, then name. Walkovers count as a win but add no goals or games.
        {t.sport === "cricket" ? " Net run rate is not calculated yet." : ""}
      </p>
    </div>
  );
}

export default function StandingsPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <StandingsLoader params={params} />
    </Suspense>
  );
}
