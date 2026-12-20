import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN } from "@/lib/formState";
import { ENTRY_SELECT, entryName, type EntryRow } from "@/lib/entryMeta";
import {
  SAVED_MATCH_COLUMNS,
  qualifierText,
  savedMatchTitle,
  winnerOf,
  type SavedMatch,
} from "@/lib/fixtureDisplay";
import { resultText, type ResultLike } from "@/lib/resultDisplay";
import { resultToInput } from "@/lib/resultRules";
import { formatDate } from "@/lib/tournamentMeta";
import { AwaitingControls, ReopenControls } from "./ResultControls";
import { MatchSchedule } from "./MatchSchedule";
import { ManOfMatchForm, type MotmPlayer } from "./ManOfMatchForm";
import { ButtonLink } from "@/components/Button";
import { ResultForm } from "./ResultForm";
import { Loading } from "@/components/Loading";
import { supabaseLoadError } from "@/lib/logSupabaseError";

type ResultRow = ResultLike & {
  notes: string | null;
  entered_at: string;
  confirmed_at: string | null;
};

async function MatchLoader({
  params,
}: {
  params: Promise<{ id: string; matchId: string }>;
}) {
  const { id, matchId } = await params;
  if (!UUID_PATTERN.test(id) || !UUID_PATTERN.test(matchId)) notFound();

  const supabase = await createClient();
  const t = await getOwnTournament(supabase, id);
  if (!t) notFound();

  const { data: matchData, error: matchError } = await supabase
    .from("matches")
    .select(SAVED_MATCH_COLUMNS)
    .eq("tournament_id", id)
    .order("round")
    .order("match_no");
  if (matchError) throw supabaseLoadError("dashboard.match.otloadfixtures", matchError, "Could not load fixtures");
  const all = (matchData ?? []) as unknown as SavedMatch[];
  const m = all.find((x) => x.id === matchId);
  if (!m) notFound();
  const byId = new Map(all.map((x) => [x.id, x]));

  const { data: entryData, error: entryError } = await supabase
    .from("entries")
    .select(ENTRY_SELECT)
    .eq("tournament_id", id);
  if (entryError) throw supabaseLoadError("dashboard.match.notloadentries", entryError, "Could not load entries");
  const entryRows = (entryData ?? []) as unknown as EntryRow[];
  const nameById = new Map(entryRows.map((e) => [e.id, entryName(e)]));

  const side = (
    entryId: string | null,
    sourceId: string | null,
    qualifier: string | null
  ) => {
    if (entryId) return nameById.get(entryId) ?? "Unknown entry";
    if (qualifier) return qualifierText(qualifier);
    const s = sourceId ? byId.get(sourceId) : undefined;
    return s ? winnerOf(s.round_label, s.match_no) : "To be decided";
  };
  const homeName = side(m.home_entry_id, m.home_source_match_id, m.home_qualifier);
  const awayName = side(m.away_entry_id, m.away_source_match_id, m.away_qualifier);
  const decided = m.home_entry_id !== null && m.away_entry_id !== null;

  const { data: resultData, error: resultError } = await supabase
    .from("match_results")
    .select("outcome, decided_by, home_score, away_score, details, notes, entered_at, confirmed_at")
    .eq("match_id", matchId)
    .maybeSingle();
  if (resultError) throw supabaseLoadError("dashboard.match.tloadtheresult", resultError, "Could not load the result");
  const result = (resultData as unknown as ResultRow) ?? null;
  const isKnockout = t.format === "single_elimination";

  // Squads of both teams (for man of the match) and the current choice.
  const teamOf = (entryId: string | null) =>
    entryRows.find((e) => e.id === entryId)?.team ?? null;
  const homeTeam = teamOf(m.home_entry_id);
  const awayTeam = teamOf(m.away_entry_id);
  let motmPlayers: MotmPlayer[] = [];
  let currentMotm: string | null = null;
  if (homeTeam && awayTeam) {
    const { data: mem } = await supabase
      .from("team_members")
      .select("id, team_id, full_name, shirt_number")
      .in("team_id", [homeTeam.id, awayTeam.id])
      .eq("is_active", true)
      .order("shirt_number", { ascending: true });
    motmPlayers = (
      (mem ?? []) as { id: string; team_id: string; full_name: string; shirt_number: number | null }[]
    ).map((p) => ({
      id: p.id,
      name: p.full_name,
      shirt: p.shirt_number,
      team: p.team_id === homeTeam.id ? homeTeam.name : awayTeam.name,
    }));
    const { data: mm } = await supabase
      .from("matches")
      .select("motm_player_id")
      .eq("id", matchId)
      .maybeSingle();
    currentMotm = (mm as { motm_player_id: string | null } | null)?.motm_player_id ?? null;
  }

  return (
    <div className="space-y-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">
          {savedMatchTitle(t.format, m)} ·{" "}
          <span className="capitalize">{m.status.replace(/_/g, " ")}</span>
        </p>
        <h1 className="mt-2 font-display text-4xl font-black uppercase leading-none tracking-tight sm:text-5xl">
          {homeName} <span className="text-muted">v</span> {awayName}
        </h1>
        <div className="mt-3">
          <MatchSchedule
            tournamentId={t.id}
            matchId={m.id}
            status={m.status}
            scheduledAt={m.scheduled_at}
          />
        </div>
      </header>

      {result && (
        <section aria-labelledby="result" className="border border-line bg-surface p-5">
          <h2 id="result" className="text-xs font-semibold uppercase tracking-widest text-muted">
            {result.confirmed_at ? "Confirmed result" : "Result waiting for confirmation"}
          </h2>
          <p className="mt-2 font-display text-3xl font-black tabular-nums">
            {resultText(t.sport, result)}
          </p>
          <p className="mt-1 text-sm text-muted">
            Entered {formatDate(result.entered_at.slice(0, 10))}
            {result.confirmed_at
              ? `, confirmed ${formatDate(result.confirmed_at.slice(0, 10))}`
              : ""}
            {result.notes ? `. Notes: ${result.notes}` : ""}
          </p>
        </section>
      )}

      {m.status === "awaiting_confirmation" && (
        <AwaitingControls tournamentId={t.id} matchId={m.id} />
      )}
      {m.status === "completed" && <ReopenControls tournamentId={t.id} matchId={m.id} />}

      {t.sport === "football" && decided && (m.status === "scheduled" || m.status === "live") && (
        <section aria-labelledby="live" className="border border-line bg-surface p-5">
          <h2 id="live" className="font-semibold">
            Live scoring
          </h2>
          <p className="mt-1 max-w-xl text-sm text-ink-2">
            Record goals, scorers, cards and substitutions as they happen. The score and clock
            update for viewers automatically. Players come from each team&apos;s squad.
          </p>
          <div className="mt-4">
            <ButtonLink
              href={`/dashboard/tournaments/${t.id}/matches/${m.id}/live`}
              variant="accent"
            >
              {m.status === "live" ? "Open live scoring" : "Start live scoring"}
            </ButtonLink>
          </div>
        </section>
      )}

      {motmPlayers.length > 0 && m.status !== "scheduled" && (
        <ManOfMatchForm
          key={currentMotm ?? "none"}
          tournamentId={t.id}
          matchId={m.id}
          players={motmPlayers}
          current={currentMotm}
        />
      )}

      {(m.status === "scheduled" || m.status === "awaiting_confirmation") && (
        <section aria-labelledby="enter">
          <h2 id="enter" className="font-display text-2xl font-extrabold uppercase">
            {result ? "Edit result" : "Enter the result"}
          </h2>
          {decided && result?.confirmed_at ? (
            <p className="mt-3 border border-line bg-surface p-5 text-sm text-ink-2">
              This result is confirmed. To correct it, reopen it above first — that
              keeps the confirmation workflow and knockout progression intact.
            </p>
          ) : decided ? (
            <div className="mt-4">
              <ResultForm
                key={`${m.status}-${result?.entered_at ?? "none"}`}
                tournamentId={t.id}
                matchId={m.id}
                sport={t.sport}
                isKnockout={isKnockout}
                homeName={homeName}
                awayName={awayName}
                initial={result ? resultToInput(t.sport, result) : null}
                editMode={!!result}
              />
            </div>
          ) : (
            <p className="mt-3 border border-line bg-surface p-5 text-sm text-ink-2">
              Both sides of this match are not decided yet. Results can be entered
              once the earlier matches that feed it are confirmed.
            </p>
          )}
        </section>
      )}
    </div>
  );
}

export default function MatchPage({
  params,
}: {
  params: Promise<{ id: string; matchId: string }>;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <MatchLoader params={params} />
    </Suspense>
  );
}
