// Player statistics, leaderboards and awards — presentation helpers.
// The numbers come from the database (tournament_player_stats /
// award_candidates RPCs), derived from verified match events of finalized
// matches. This module only shapes them for display; it never invents data.

export type PlayerStatsRow = {
  player_id: string;
  player_name: string;
  team_name: string;
  team_logo_url: string | null;
  /** Present on the organizer's dashboard rows; not exposed publicly. */
  shirt_number?: number | null;
  goals: number;
  penalties_scored: number;
  own_goals: number;
  assists: number;
  yellow_cards: number;
  red_cards: number;
  appearances: number;
  starts: number;
  minutes: number;
  clean_sheets: number;
  shootout_scored: number;
  shootout_missed: number;
};

export type AwardCandidateRow = {
  award_key: string;
  player_id: string;
  player_name: string;
  team_name: string;
  metric: number;
  basis: string;
};

export type ConfirmedAwardRow = {
  award_key: string;
  winner_player_id: string;
  player_name: string;
  team_name: string | null;
  selection_source: string;
  notes: string | null;
};

export const AWARD_KEYS = [
  "golden_boot",
  "playmaker",
  "golden_glove",
  "player_of_the_tournament",
  "mvp",
  "best_defender",
  "fair_play",
] as const;

export type AwardKey = (typeof AWARD_KEYS)[number];

export function isAwardKey(v: string): v is AwardKey {
  return (AWARD_KEYS as readonly string[]).includes(v);
}

export const AWARD_LABELS: Record<AwardKey, string> = {
  golden_boot: "Golden Boot — Top Scorer",
  playmaker: "Playmaker — Top Assist Provider",
  golden_glove: "Golden Glove — Best Goalkeeper",
  player_of_the_tournament: "Player of the Tournament",
  mvp: "Most Valuable Player",
  best_defender: "Best Defender",
  fair_play: "Fair Play Award",
};

/** Awards the statistics can support with candidates; the rest are chosen by
 *  the organizer (or not awarded at all). */
export const STATISTICS_BACKED_AWARDS: AwardKey[] = [
  "golden_boot",
  "playmaker",
  "golden_glove",
  "fair_play",
];

export type LeaderboardColumn = {
  key: keyof PlayerStatsRow;
  label: string;
  /** Keep only rows where this metric is greater than zero (award-style
   *  boards such as clean sheets would be noise otherwise). */
  nonzeroOnly?: boolean;
};

export const LEADERBOARDS: LeaderboardColumn[] = [
  { key: "goals", label: "Top scorers", nonzeroOnly: true },
  { key: "assists", label: "Top assist providers", nonzeroOnly: true },
  { key: "appearances", label: "Most appearances", nonzeroOnly: true },
  { key: "minutes", label: "Most minutes played", nonzeroOnly: true },
  { key: "clean_sheets", label: "Most clean sheets (goalkeepers)", nonzeroOnly: true },
  { key: "yellow_cards", label: "Most yellow cards", nonzeroOnly: true },
  { key: "red_cards", label: "Most red cards", nonzeroOnly: true },
];

export type RankedPlayer = {
  player: PlayerStatsRow;
  value: number;
  rank: number;
};

/**
 * Standard competition ranking ("1224"): players with equal statistics share
 * the same rank, and the next distinct value skips the occupied places.
 * The list is sorted by value desc, then player name asc for stable display.
 */
export function rankWithTies(
  rows: PlayerStatsRow[],
  key: keyof PlayerStatsRow
): RankedPlayer[] {
  const sorted = [...rows].sort((a, b) => {
    const d = (Number(b[key]) || 0) - (Number(a[key]) || 0);
    if (d !== 0) return d;
    return a.player_name.localeCompare(b.player_name);
  });
  const out: RankedPlayer[] = [];
  let prevValue: number | null = null;
  let prevRank = 0;
  sorted.forEach((player, i) => {
    const value = Number(player[key]) || 0;
    const rank = value === prevValue ? prevRank : i + 1;
    out.push({ player, value, rank });
    prevValue = value;
    prevRank = rank;
  });
  return out;
}

/** A leaderboard without its zero rows (unless everything is zero). */
export function leaderboardRows(
  rows: PlayerStatsRow[],
  column: LeaderboardColumn
): RankedPlayer[] {
  const ranked = rankWithTies(rows, column.key);
  const nonzero = ranked.filter((r) => r.value > 0);
  return column.nonzeroOnly && nonzero.length > 0 ? nonzero : ranked;
}
