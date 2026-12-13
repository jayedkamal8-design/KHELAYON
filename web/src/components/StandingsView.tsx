import type { StandingRow } from "@/lib/standings";

type Col = { head: string; title: string; value: (r: StandingRow) => string | number; strong?: boolean };

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");

const COLUMNS: Record<string, Col[]> = {
  football: [
    { head: "P", title: "Played", value: (r) => r.played },
    { head: "W", title: "Won", value: (r) => r.won },
    { head: "D", title: "Drawn", value: (r) => r.drawn },
    { head: "L", title: "Lost", value: (r) => r.lost },
    { head: "GF", title: "Goals for", value: (r) => r.scoreFor },
    { head: "GA", title: "Goals against", value: (r) => r.scoreAgainst },
    { head: "GD", title: "Goal difference", value: (r) => signed(r.diff) },
    { head: "Pts", title: "Points", value: (r) => r.points, strong: true },
  ],
  cricket: [
    { head: "P", title: "Played", value: (r) => r.played },
    { head: "W", title: "Won", value: (r) => r.won },
    { head: "L", title: "Lost", value: (r) => r.lost },
    { head: "T", title: "Tied", value: (r) => r.drawn },
    { head: "NR", title: "No result", value: (r) => r.noResult },
    { head: "Pts", title: "Points", value: (r) => r.points, strong: true },
  ],
  badminton: [
    { head: "P", title: "Matches played", value: (r) => r.played },
    { head: "W", title: "Won", value: (r) => r.won },
    { head: "L", title: "Lost", value: (r) => r.lost },
    { head: "GW", title: "Games won", value: (r) => r.scoreFor },
    { head: "GL", title: "Games lost", value: (r) => r.scoreAgainst },
    { head: "+/-", title: "Rally point difference", value: (r) => signed(r.pointDiff) },
    { head: "Pts", title: "Points (wins)", value: (r) => r.points, strong: true },
  ],
};

export function StandingsView({ sport, rows }: { sport: string; rows: StandingRow[] }) {
  const cols = COLUMNS[sport] ?? COLUMNS.football;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] text-sm tabular-nums">
        <caption className="sr-only">League standings</caption>
        <thead>
          <tr className="border-b border-ink/20 text-[11px] uppercase tracking-widest text-muted">
            <th scope="col" className="w-8 py-2 pr-2 text-left font-semibold">#</th>
            <th scope="col" className="py-2 pr-2 text-left font-semibold">Team</th>
            {cols.map((c) => (
              <th key={c.head} scope="col" title={c.title} className="px-2 py-2 text-right font-semibold">
                <abbr title={c.title} className="no-underline">{c.head}</abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-line">
              <td className="py-2.5 pr-2 font-display text-base font-extrabold">{r.rank}</td>
              <td className="py-2.5 pr-2 font-medium">{r.name}</td>
              {cols.map((c) => (
                <td
                  key={c.head}
                  className={`px-2 py-2.5 text-right ${c.strong ? "font-display text-lg font-extrabold" : ""}`}
                >
                  {c.value(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
