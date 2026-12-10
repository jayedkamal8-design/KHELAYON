import {
  demoAttention,
  demoFixtureGroups,
  demoTournaments,
} from "@/lib/demoData";
import { StatusChip } from "./StatusChip";

const nav = [
  "Overview",
  "Tournaments",
  "Registrations",
  "Fixtures",
  "Match centre",
  "Standings",
];

const sportDot = {
  Football: "bg-turf",
  Cricket: "bg-brass",
  Badminton: "bg-court",
} as const;

export function DashboardPreview() {
  const upcoming = demoFixtureGroups[0].fixtures;
  return (
    <div className="flex overflow-hidden rounded-sm border border-line bg-canvas text-ink">
      <aside className="hidden w-40 shrink-0 bg-night p-3 text-white sm:block">
        <p className="font-display text-xl font-extrabold">Khelayon</p>
        <ul className="mt-5 space-y-1 text-xs">
          {nav.map((n, i) => (
            <li
              key={n}
              className={`px-2 py-1.5 ${
                i === 0
                  ? "border-l-2 border-accent bg-night-2 text-white"
                  : "border-l-2 border-transparent text-white/60"
              }`}
            >
              {n}
            </li>
          ))}
        </ul>
      </aside>

      <div className="min-w-0 flex-1 space-y-6 p-4">
        <section>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-muted">
            Needs your attention
          </p>
          <ul className="mt-2 grid gap-px bg-line sm:grid-cols-3">
            {demoAttention.map((a) => (
              <li key={a.text} className="bg-surface p-3">
                <p className="font-display text-4xl font-black leading-none tabular-nums">
                  {a.count}
                </p>
                <p className="mt-1 text-xs text-ink-2">{a.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-muted">
            Upcoming matches
          </p>
          <ul className="mt-2 border-t border-ink/20 text-sm">
            {upcoming.map((f) => (
              <li
                key={f.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-2"
              >
                <span className="w-20 text-xs font-semibold uppercase tracking-wider text-muted">
                  {f.slot}
                </span>
                <span className="min-w-0 flex-1 font-medium">
                  {f.home} v {f.away}
                </span>
                <span className="text-xs text-muted">{f.venue}</span>
                <StatusChip status={f.status} />
              </li>
            ))}
          </ul>
        </section>

        <section>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-muted">
            Tournaments
          </p>
          <ul className="mt-2 border-t border-ink/20 text-sm">
            {demoTournaments.map((t) => (
              <li
                key={t.name}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-2"
              >
                <span
                  aria-hidden
                  className={`h-2.5 w-2.5 ${sportDot[t.sport]}`}
                />
                <span className="min-w-0 flex-1 font-medium">{t.name}</span>
                <span className="text-xs text-muted">
                  {t.sport} · {t.meta}
                </span>
                <StatusChip status={t.status} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
