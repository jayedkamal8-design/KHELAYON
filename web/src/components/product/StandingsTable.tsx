import type { StandingRow } from "@/lib/demoData";

const fmtGd = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");

export function StandingsTable({
  rows,
  qualifyCount = 2,
}: {
  rows: StandingRow[];
  qualifyCount?: number;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[440px] text-sm tabular-nums">
        <caption className="sr-only">League standings</caption>
        <thead>
          <tr className="border-b border-ink/20 text-[11px] uppercase tracking-widest text-muted">
            <th scope="col" className="w-8 py-2 pr-2 text-left font-semibold">#</th>
            <th scope="col" className="py-2 pr-2 text-left font-semibold">Team</th>
            <th scope="col" className="py-2 px-2 text-right font-semibold">P</th>
            <th scope="col" className="py-2 px-2 text-right font-semibold">W</th>
            <th scope="col" className="py-2 px-2 text-right font-semibold">D</th>
            <th scope="col" className="py-2 px-2 text-right font-semibold">L</th>
            <th scope="col" className="py-2 px-2 text-right font-semibold">GD</th>
            <th scope="col" className="py-2 pl-2 text-right font-semibold">Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.team} className="border-b border-line">
              <td
                className={`py-2.5 pr-2 font-display text-base font-extrabold ${
                  i < qualifyCount ? "border-l-2 border-turf pl-2" : "pl-2.5"
                }`}
              >
                {i + 1}
              </td>
              <td className="py-2.5 pr-2 font-medium">{r.team}</td>
              <td className="px-2 py-2.5 text-right">{r.p}</td>
              <td className="px-2 py-2.5 text-right">{r.w}</td>
              <td className="px-2 py-2.5 text-right">{r.d}</td>
              <td className="px-2 py-2.5 text-right">{r.l}</td>
              <td className="px-2 py-2.5 text-right">{fmtGd(r.gd)}</td>
              <td className="py-2.5 pl-2 text-right font-display text-lg font-extrabold">
                {r.pts}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 flex items-center gap-2 text-xs text-muted">
        <span aria-hidden className="inline-block h-3 w-0.5 bg-turf" />
        Qualifies for the knockout stage
      </p>
    </div>
  );
}
