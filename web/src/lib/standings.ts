// League tables, always CALCULATED from confirmed results. Nothing is stored,
// so a table can never disagree with the scores.

export type Competitor = { key: string; name: string };

export type StandingResult = {
  homeKey: string;
  awayKey: string;
  outcome: string;
  homeScore: number | null;
  awayScore: number | null;
  decidedBy: string;
  details: Record<string, unknown> | null;
};

export type StandingRow = {
  key: string;
  name: string;
  rank: number;
  played: number;
  won: number;
  drawn: number; // draws (football) or ties (cricket)
  lost: number;
  noResult: number;
  scoreFor: number; // goals (football) or games (badminton)
  scoreAgainst: number;
  diff: number;
  pointsFor: number; // badminton rally points
  pointsAgainst: number;
  pointDiff: number;
  points: number;
};

type SortKey = "points" | "wins" | "diff" | "scoreFor" | "pointDiff";

// Tie-breakers are per sport, in order. Add or reorder here without touching
// the calculation. (A per-tournament setting will build on this later.)
export const TIE_BREAKERS: Record<string, SortKey[]> = {
  football: ["points", "diff", "scoreFor"],
  cricket: ["points", "wins"],
  badminton: ["points", "diff", "pointDiff"],
};

const POINTS: Record<string, { win: number; draw: number; noResult: number }> = {
  football: { win: 3, draw: 1, noResult: 0 },
  cricket: { win: 2, draw: 1, noResult: 1 },
  badminton: { win: 1, draw: 0, noResult: 0 },
};

function blank(c: Competitor): StandingRow {
  return {
    key: c.key,
    name: c.name,
    rank: 0,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    noResult: 0,
    scoreFor: 0,
    scoreAgainst: 0,
    diff: 0,
    pointsFor: 0,
    pointsAgainst: 0,
    pointDiff: 0,
    points: 0,
  };
}

function gamePoints(details: Record<string, unknown> | null): [number, number][] {
  const g = details?.games;
  if (!Array.isArray(g)) return [];
  const out: [number, number][] = [];
  for (const x of g) {
    if (Array.isArray(x) && typeof x[0] === "number" && typeof x[1] === "number") {
      out.push([x[0], x[1]]);
    }
  }
  return out;
}

export function computeStandings(
  sport: string,
  competitors: Competitor[],
  results: StandingResult[]
): StandingRow[] {
  const table = new Map(competitors.map((c) => [c.key, blank(c)]));
  const pts = POINTS[sport] ?? POINTS.football;

  for (const r of results) {
    const home = table.get(r.homeKey);
    const away = table.get(r.awayKey);
    if (!home || !away) continue;
    home.played++;
    away.played++;

    if (r.outcome === "home_win" || r.outcome === "away_win") {
      const w = r.outcome === "home_win" ? home : away;
      const l = r.outcome === "home_win" ? away : home;
      w.won++;
      l.lost++;
      w.points += pts.win;
    } else if (r.outcome === "draw" || r.outcome === "tie") {
      home.drawn++;
      away.drawn++;
      home.points += pts.draw;
      away.points += pts.draw;
    } else if (r.outcome === "no_result") {
      home.noResult++;
      away.noResult++;
      home.points += pts.noResult;
      away.points += pts.noResult;
    }

    // Scores: football goals / badminton games. Walkovers carry no scores.
    if (r.homeScore !== null && r.awayScore !== null && sport !== "cricket") {
      home.scoreFor += r.homeScore;
      home.scoreAgainst += r.awayScore;
      away.scoreFor += r.awayScore;
      away.scoreAgainst += r.homeScore;
    }
    if (sport === "badminton") {
      for (const [h, a] of gamePoints(r.details)) {
        home.pointsFor += h;
        home.pointsAgainst += a;
        away.pointsFor += a;
        away.pointsAgainst += h;
      }
    }
  }

  const rows = [...table.values()];
  for (const row of rows) {
    row.diff = row.scoreFor - row.scoreAgainst;
    row.pointDiff = row.pointsFor - row.pointsAgainst;
  }

  const order = TIE_BREAKERS[sport] ?? TIE_BREAKERS.football;
  const value = (row: StandingRow, k: SortKey): number =>
    k === "points"
      ? row.points
      : k === "wins"
        ? row.won
        : k === "diff"
          ? row.diff
          : k === "scoreFor"
            ? row.scoreFor
            : row.pointDiff;

  rows.sort((a, b) => {
    for (const k of order) {
      const d = value(b, k) - value(a, k);
      if (d !== 0) return d;
    }
    return a.name.localeCompare(b.name);
  });
  rows.forEach((row, i) => (row.rank = i + 1));
  return rows;
}
