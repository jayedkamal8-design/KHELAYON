import type { GeneratedMatch } from "./fixtureGenerator";

export type DisplayMatch = {
  key: string;
  title: string;
  home: string;
  away: string;
  status?: string;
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
};

export const SAVED_MATCH_COLUMNS =
  "id, round, match_no, round_label, status, home_entry_id, away_entry_id, home_source_match_id, away_source_match_id";

function titleFor(format: string, label: string, matchNo: number): string {
  if (label === "Final") return "Final";
  if (format === "round_robin") return `Match ${matchNo}`;
  return `${label} ${matchNo}`;
}

function winnerOf(label: string, matchNo: number): string {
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
      title: titleFor(format, m.roundLabel, m.matchNo),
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
  labelOf: (entryId: string) => string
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
      title: titleFor(format, m.round_label, m.match_no),
      home: side(m.home_entry_id, m.home_source_match_id),
      away: side(m.away_entry_id, m.away_source_match_id),
      status: m.status,
    });
    rounds.set(m.round, r);
  }
  return [...rounds.values()];
}
