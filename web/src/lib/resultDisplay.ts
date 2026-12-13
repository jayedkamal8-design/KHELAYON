// Plain-text summary of a result, used on fixtures, match and public pages.

export type ResultLike = {
  outcome: string;
  decided_by: string;
  home_score: number | null;
  away_score: number | null;
  details: Record<string, unknown> | null;
};

export function resultText(sport: string, r: ResultLike): string {
  const details = r.details ?? {};

  if (r.decided_by === "walkover") {
    return r.outcome === "home_win" ? "Walkover (home)" : "Walkover (away)";
  }

  if (sport === "badminton") {
    const games = Array.isArray(details.games) ? (details.games as unknown[]) : [];
    const text = games
      .filter((g): g is number[] => Array.isArray(g) && g.length === 2)
      .map((g) => `${g[0]}-${g[1]}`)
      .join(", ");
    const suffix = r.decided_by === "retirement" ? " (retired)" : "";
    return `${r.home_score ?? 0} – ${r.away_score ?? 0}${text ? ` (${text})` : ""}${suffix}`;
  }

  if (sport === "cricket") {
    const label =
      r.outcome === "home_win"
        ? "Home win"
        : r.outcome === "away_win"
          ? "Away win"
          : r.outcome === "tie"
            ? "Tie"
            : "No result";
    const margin = typeof details.margin === "string" ? details.margin : "";
    const hr = details.homeRuns;
    const ar = details.awayRuns;
    const runs = typeof hr === "number" && typeof ar === "number" ? ` (${hr} v ${ar})` : "";
    return `${label}${margin ? `, ${margin}` : ""}${runs}`;
  }

  // football
  const score = `${r.home_score ?? 0} – ${r.away_score ?? 0}`;
  const pens = Array.isArray(details.penalties) ? (details.penalties as number[]) : null;
  if (r.decided_by === "penalties" && pens) return `${score} (pens ${pens[0]}-${pens[1]})`;
  if (r.decided_by === "extra_time") return `${score} (after extra time)`;
  return score;
}

export function outcomeLabel(outcome: string): string {
  switch (outcome) {
    case "home_win":
      return "Home win";
    case "away_win":
      return "Away win";
    case "draw":
      return "Draw";
    case "tie":
      return "Tie";
    default:
      return "No result";
  }
}
