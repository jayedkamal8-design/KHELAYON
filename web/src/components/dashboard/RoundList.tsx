import Link from "next/link";
import type { DisplayRound } from "@/lib/fixtureDisplay";

export function RoundList({ rounds }: { rounds: DisplayRound[] }) {
  return (
    <div className="space-y-8">
      {rounds.map((r) => (
        <section key={r.round} aria-label={r.label}>
          <h3 className="font-display text-xl font-extrabold uppercase tracking-wide">
            {r.label}
          </h3>
          <ul className="mt-2 border-t border-ink/20">
            {r.matches.map((m) => (
              <li
                key={m.key}
                className="grid gap-1 border-b border-line py-3 sm:grid-cols-[8rem_1fr_10rem] sm:items-center sm:gap-4"
              >
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  {m.href ? (
                    <Link href={m.href} className="underline">
                      {m.title}
                    </Link>
                  ) : (
                    m.title
                  )}
                  {m.group ? (
                    <span className="ml-1.5 rounded-sm bg-canvas px-1.5 py-0.5 font-normal normal-case tracking-normal text-ink-2">
                      Group {m.group}
                    </span>
                  ) : null}
                </span>
                <span className="flex items-center gap-3 font-medium">
                  <span className="flex-1 text-right">{m.home}</span>
                  <span className="min-w-[2.5rem] text-center text-sm font-semibold text-muted">
                    v
                  </span>
                  <span className="flex-1">{m.away}</span>
                </span>
                <span className="text-xs text-muted">
                  {m.when ? (
                    <span className="block font-semibold text-ink-2">{m.when}</span>
                  ) : null}
                  {m.score ? (
                    <span className="block font-display text-lg font-extrabold text-ink tabular-nums">
                      {m.score}
                    </span>
                  ) : null}
                  <span className="capitalize">
                    {m.status ? m.status.replace(/_/g, " ") : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
