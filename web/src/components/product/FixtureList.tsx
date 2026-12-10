import type { FixtureGroup } from "@/lib/demoData";
import { StatusChip } from "./StatusChip";

export function FixtureList({ groups }: { groups: FixtureGroup[] }) {
  return (
    <div className="space-y-8">
      {groups.map((g) => (
        <section key={g.title}>
          <h3 className="font-display text-xl font-extrabold uppercase tracking-wide">
            {g.title}
          </h3>
          <ul className="mt-2 border-t border-ink/20">
            {g.fixtures.map((f) => (
              <li
                key={f.id}
                className="grid gap-1 border-b border-line py-3 sm:grid-cols-[5.5rem_1fr_5.5rem_6.5rem] sm:items-center sm:gap-4"
              >
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  {f.slot}
                </span>
                <span className="flex items-center gap-3 font-medium">
                  <span className="flex-1 text-right">{f.home}</span>
                  <span className="min-w-[3.5rem] text-center font-display text-xl font-extrabold tabular-nums">
                    {f.score ? `${f.score[0]} – ${f.score[1]}` : "v"}
                  </span>
                  <span className="flex-1">{f.away}</span>
                </span>
                <span className="text-xs text-muted">{f.venue}</span>
                <span>
                  <StatusChip status={f.status} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
