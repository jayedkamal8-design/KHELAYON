import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ListSkeleton } from "@/components/Skeleton";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN } from "@/lib/formState";
import {
  LEADERBOARDS,
  leaderboardRows,
  type AwardCandidateRow,
  type PlayerStatsRow,
} from "@/lib/playerStats";
import { supabaseLoadError } from "@/lib/logSupabaseError";
import { AwardsPanel } from "./AwardsPanel";

export default function TournamentStatsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<ListSkeleton rows={8} />}>
      <StatsLoader params={params} />
    </Suspense>
  );
}

async function StatsLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const supabase = await createClient();
  const t = await getOwnTournament(supabase, id);
  if (!t) notFound();

  const [{ data: statsData, error: statsError }, { data: candData }, { data: awardData }, { data: teamData }] =
    await Promise.all([
      supabase.rpc("tournament_player_stats", { p_tournament: id }),
      supabase.rpc("award_candidates", { p_tournament: id }),
      supabase
        .from("tournament_awards")
        .select("award_key, winner_player_id, selection_source, notes, confirmed_at")
        .eq("tournament_id", id),
      supabase.from("teams").select("id, name").order("name"),
    ]);
  if (statsError) {
    throw supabaseLoadError("dashboard.stats.load", statsError, "Could not load player statistics");
  }

  const rows = (statsData ?? []) as unknown as (PlayerStatsRow & { shirt_number: number | null })[];
  const candidates = (candData ?? []) as unknown as AwardCandidateRow[];
  const awards = ((awardData ?? []) as unknown as {
    award_key: string;
    winner_player_id: string | null;
    selection_source: string;
    notes: string | null;
    confirmed_at: string | null;
  }[]).map((a) => ({ ...a, confirmed: a.confirmed_at !== null }));
  const teams = (teamData ?? []) as unknown as { id: string; name: string }[];
  const players = rows.map((r) => ({
    player_id: r.player_id,
    player_name: r.player_name,
    team_name: r.team_name,
  }));

  return (
    <div className="space-y-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">
          {t.name} · Player statistics
        </p>
        <h1 className="mt-1 font-display text-3xl font-black uppercase leading-none tracking-tight">
          Stats &amp; awards
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-2">
          {t.sport === "football"
            ? "Derived from the recorded events of finished matches — cancelled events are excluded and corrections recalculate automatically."
            : "Player statistics are available for football so far. Awards can still be selected manually for any sport."}
        </p>
      </header>

      {t.sport === "football" && rows.length > 0 && (
        <section aria-labelledby="boards-heading">
          <h2 id="boards-heading" className="font-display text-xl font-extrabold uppercase tracking-wide">
            Leaderboards
          </h2>
          <div className="mt-4 grid gap-8 lg:grid-cols-2">
            {LEADERBOARDS.map((col) => {
              const ranked = leaderboardRows(rows, col).slice(0, 10);
              return (
                <div key={String(col.key)}>
                  <h3 className="font-semibold">{col.label}</h3>
                  {ranked.length === 0 ? (
                    <p className="mt-2 text-sm text-muted">No data yet.</p>
                  ) : (
                    <ol className="mt-2 divide-y divide-line border border-line bg-surface text-sm">
                      {ranked.map(({ rank, player, value }) => (
                        <li key={`${col.key}-${player.player_id}`} className="flex items-center gap-3 px-3 py-2">
                          <span className="w-7 shrink-0 text-center font-display font-black tabular-nums">
                            {rank}
                          </span>
                          <span className="min-w-0 flex-1 truncate font-semibold">
                            {player.player_name}
                            {typeof player.shirt_number === "number" ? (
                              <span className="ml-1 text-xs text-muted">#{player.shirt_number}</span>
                            ) : null}
                          </span>
                          <span className="hidden min-w-0 max-w-[10rem] truncate text-ink-2 sm:block">
                            {player.team_name}
                          </span>
                          <span className="w-12 shrink-0 text-right font-bold tabular-nums">{value}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {t.sport === "football" && rows.length > 0 && (
        <section aria-labelledby="table-heading">
          <h2 id="table-heading" className="font-display text-xl font-extrabold uppercase tracking-wide">
            All players
          </h2>
          <div className="mt-3 overflow-x-auto border border-line bg-surface">
            <table className="w-full min-w-[52rem] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-widest text-muted">
                  <th className="px-3 py-2">Player</th>
                  <th className="px-3 py-2">Team</th>
                  <th className="px-3 py-2 text-right">Goals</th>
                  <th className="px-3 py-2 text-right">Pen scored</th>
                  <th className="px-3 py-2 text-right">Assists</th>
                  <th className="px-3 py-2 text-right">Apps</th>
                  <th className="px-3 py-2 text-right">Starts</th>
                  <th className="px-3 py-2 text-right">Min</th>
                  <th className="px-3 py-2 text-right">Clean sheets</th>
                  <th className="px-3 py-2 text-right">Yellow</th>
                  <th className="px-3 py-2 text-right">Red</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.player_id} className="border-b border-line last:border-0">
                    <td className="px-3 py-2 font-semibold">
                      {p.player_name}
                      {typeof p.shirt_number === "number" ? (
                        <span className="ml-1 text-xs text-muted">#{p.shirt_number}</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-ink-2">{p.team_name}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.goals}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.penalties_scored}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.assists}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.appearances}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.starts}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.minutes}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.clean_sheets}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.yellow_cards}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.red_cards}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <AwardsPanel
        tournamentId={id}
        players={players}
        candidates={candidates}
        awards={awards}
        teams={teams}
      />
    </div>
  );
}
