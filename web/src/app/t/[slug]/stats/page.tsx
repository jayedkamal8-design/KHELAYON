import { Suspense } from "react";
import { ListSkeleton } from "@/components/Skeleton";
import { createPublicClient } from "@/lib/supabase/public";
import { loadPublicTournament } from "@/lib/publicTournament";
import {
  AWARD_LABELS,
  LEADERBOARDS,
  leaderboardRows,
  rankWithTies,
  type AwardKey,
  type ConfirmedAwardRow,
  type PlayerStatsRow,
} from "@/lib/playerStats";

export default function PublicStatsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-5 py-12">
          <ListSkeleton rows={8} />
        </div>
      }
    >
      <StatsContent params={params} />
    </Suspense>
  );
}

function Board({
  title,
  rows,
  unit,
}: {
  title: string;
  rows: { rank: number; player: PlayerStatsRow; value: number }[];
  unit: string;
}) {
  if (rows.length === 0) return null;
  return (
    <div>
      <h3 className="font-display text-xl font-extrabold uppercase tracking-wide">
        {title}
      </h3>
      <ol className="mt-3 divide-y divide-line border border-line bg-surface">
        {rows.map(({ rank, player, value }) => (
          <li
            key={`${title}-${player.player_id}`}
            className="flex items-center gap-3 px-4 py-2.5 text-sm"
          >
            <span className="w-8 shrink-0 text-center font-display text-base font-black tabular-nums">
              {rank}
            </span>
            <span className="min-w-0 flex-1 truncate font-semibold">{player.player_name}</span>
            <span className="hidden min-w-0 max-w-[12rem] truncate text-ink-2 sm:block">
              {player.team_name}
            </span>
            <span className="w-16 shrink-0 text-right font-bold tabular-nums">
              {value}
              <span className="ml-1 text-xs font-medium text-muted">{unit}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

async function StatsContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { t } = await loadPublicTournament(slug);

  const supabase = createPublicClient();
  const [{ data: statsData }, { data: awardData }] = await Promise.all([
    supabase.rpc("public_player_stats", { p_slug: slug }),
    supabase.rpc("public_confirmed_awards", { p_slug: slug }),
  ]);
  const rows = (statsData ?? []) as unknown as PlayerStatsRow[];
  const awards = (awardData ?? []) as unknown as ConfirmedAwardRow[];

  return (
    <section className="mx-auto max-w-6xl px-5 py-10">
      <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
        Player statistics
      </h2>
      <p className="mt-2 max-w-2xl text-sm text-ink-2">
        {t.sport === "football"
          ? "Compiled from the recorded events of finished matches. Cancelled events are not counted."
          : "Player statistics are available for football so far."}
      </p>

      {awards.length > 0 && (
        <div className="mt-8">
          <h3 className="font-display text-xl font-extrabold uppercase tracking-wide">
            Awards
          </h3>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {awards.map((a) => (
              <li key={a.award_key} className="border border-line bg-surface p-4">
                <p className="text-xs font-semibold uppercase tracking-widest text-muted">
                  {AWARD_LABELS[a.award_key as AwardKey] ?? a.award_key}
                </p>
                <p className="mt-1 font-semibold">
                  {a.player_name}
                  {a.team_name ? <span className="text-ink-2"> · {a.team_name}</span> : null}
                </p>
                {a.notes && <p className="mt-1 text-xs text-ink-2">{a.notes}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {t.sport === "football" && rows.length > 0 && (
        <>
          <div className="mt-10 grid gap-10 lg:grid-cols-2">
            {LEADERBOARDS.map((col) => (
              <Board
                key={String(col.key)}
                title={col.label}
                rows={leaderboardRows(rows, col).slice(0, 10)}
                unit={col.key === "minutes" ? "min" : ""}
              />
            ))}
          </div>

          <div className="mt-12">
            <h3 className="font-display text-xl font-extrabold uppercase tracking-wide">
              All players
            </h3>
            <div className="mt-3 overflow-x-auto border border-line bg-surface">
              <table className="w-full min-w-[46rem] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs uppercase tracking-widest text-muted">
                    <th className="px-3 py-2">Player</th>
                    <th className="px-3 py-2">Team</th>
                    <th className="px-3 py-2 text-right">Goals</th>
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
                  {[...rankWithTies(rows, "goals")]
                    .map((r) => r.player)
                    .map((p) => (
                      <tr key={p.player_id} className="border-b border-line last:border-0">
                        <td className="px-3 py-2 font-semibold">{p.player_name}</td>
                        <td className="px-3 py-2 text-ink-2">{p.team_name}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{p.goals}</td>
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
          </div>
        </>
      )}
    </section>
  );
}
