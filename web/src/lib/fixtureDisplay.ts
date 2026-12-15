import type { GeneratedMatch } from "./fixtureGenerator";

export type DisplayMatch = {
  key: string;
  title: string;
  home: string;
  away: string;
  status?: string;
  href?: string;
  score?: string;
  when?: string;
};

export type DisplayRound = {
  round: number;
  label: string;
  matches: DisplayMatch[];
};

export type SavedMatch = {
  id: string;
  round: number;
  match_no: number;
  round_label: string;
  status: string;
  home_entry_id: string | null;
  away_entry_id: string | null;
  home_source_match_id: string | null;
  away_source_match_id: string | null;
  scheduled_at: string | null;
};

export const SAVED_MATCH_COLUMNS =
  "id, round, match_no, round_label, status, home_entry_id, away_entry_id, home_source_match_id, away_source_match_id, scheduled_at";

// Kick-off time as the schedule shows it: "Fri 15 Dec, 4:30 pm" (Asia/Dhaka).
export function formatKick(iso: string | null | undefined): string | undefined {
  if (!iso) return undefined;
  try {
    return new Date(iso).toLocaleString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Dhaka",
    });
  } catch {
    return undefined;
  }
}

export function matchTitle(format: string, label: string, matchNo: number): string {
  if (label === "Final") return "Final";
  if (format === "round_robin") return `Match ${matchNo}`;
  return `${label} ${matchNo}`;
}

export function winnerOf(label: string, matchNo: number): string {
  return label === "Final" ? "Winner of the Final" : `Winner of ${label} ${matchNo}`;
}

export function previewRounds(
  matches: GeneratedMatch[],
  format: string,
  labelOf: (entryId: string) => string
): DisplayRound[] {
  const labelByRoundNo = new Map<string, string>();
  for (const m of matches) labelByRoundNo.set(`${m.round}.${m.matchNo}`, m.roundLabel);

  const side = (
    entryId: string | null,
    source: { round: number; matchNo: number } | null
  ): string => {
    if (entryId) return labelOf(entryId);
    if (source)
      return winnerOf(
        labelByRoundNo.get(`${source.round}.${source.matchNo}`) ?? `Round ${source.round}`,
        source.matchNo
      );
    return "To be decided";
  };

  const rounds = new Map<number, DisplayRound>();
  for (const m of [...matches].sort((a, b) => a.round - b.round || a.matchNo - b.matchNo)) {
    const r = rounds.get(m.round) ?? { round: m.round, label: m.roundLabel, matches: [] };
    r.matches.push({
      key: `${m.round}.${m.matchNo}`,
      title: matchTitle(format, m.roundLabel, m.matchNo),
      home: side(m.homeEntryId, m.homeSource),
      away: side(m.awayEntryId, m.awaySource),
    });
    rounds.set(m.round, r);
  }
  return [...rounds.values()];
}

export function savedRounds(
  rows: SavedMatch[],
  format: string,
  labelOf: (entryId: string) => string,
  extras?: {
    hrefFor?: (matchId: string) => string;
    scoreFor?: (matchId: string) => string | undefined;
  }
): DisplayRound[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const side = (entryId: string | null, sourceId: string | null): string => {
    if (entryId) return labelOf(entryId);
    if (sourceId) {
      const s = byId.get(sourceId);
      if (s) return winnerOf(s.round_label, s.match_no);
    }
    return "To be decided";
  };

  const rounds = new Map<number, DisplayRound>();
  for (const m of [...rows].sort((a, b) => a.round - b.round || a.match_no - b.match_no)) {
    const r = rounds.get(m.round) ?? { round: m.round, label: m.round_label, matches: [] };
    r.matches.push({
      key: m.id,
      title: matchTitle(format, m.round_label, m.match_no),
      home: side(m.home_entry_id, m.home_source_match_id),
      away: side(m.away_entry_id, m.away_source_match_id),
      status: m.status,
      href: extras?.hrefFor?.(m.id),
      score: extras?.scoreFor?.(m.id),
      when: formatKick(m.scheduled_at),
    });
    rounds.set(m.round, r);
  }
  return [...rounds.values()];
}
