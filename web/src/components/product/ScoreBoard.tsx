import { demoLiveMatch } from "@/lib/demoData";
import { StatusChip } from "./StatusChip";

export function ScoreBoard({ match = demoLiveMatch }: { match?: typeof demoLiveMatch }) {
  const pct = Math.min(100, (match.minute / 90) * 100);
  const events = [...match.events].reverse();
  return (
    <div className="rounded-sm bg-night text-white">
      <div className="flex items-center justify-between gap-3 border-b border-night-line px-4 py-3 text-xs">
        <p className="font-semibold uppercase tracking-widest text-white/70">
          {match.competition} · {match.round} · {match.venue}
        </p>
        <StatusChip status="live" />
      </div>

      <div className="px-4 py-6 sm:px-6">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
          <p className="text-right font-display text-xl font-extrabold uppercase leading-tight sm:text-3xl">
            {match.home}
          </p>
          <p className="font-display text-6xl font-black tabular-nums leading-none sm:text-8xl">
            {match.homeScore}
            <span className="px-2 text-white/40">–</span>
            {match.awayScore}
          </p>
          <p className="text-left font-display text-xl font-extrabold uppercase leading-tight sm:text-3xl">
            {match.away}
          </p>
        </div>

        <div className="mt-6">
          <div className="flex justify-between text-xs tabular-nums text-white/70">
            <span>0&apos;</span>
            <span className="font-semibold text-accent">{match.minute}&apos;</span>
            <span>90&apos;</span>
          </div>
          <div className="mt-1 h-1 bg-white/15">
            <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      <ul className="border-t border-night-line px-4 py-2 sm:px-6">
        {events.map((e) => (
          <li
            key={`${e.minute}-${e.note}`}
            className="grid grid-cols-[3rem_1.25rem_1fr] items-center gap-2 border-b border-night-line py-2.5 text-sm last:border-b-0"
          >
            <span className="font-display text-lg font-extrabold tabular-nums">
              {e.minute}&apos;
            </span>
            {e.kind === "goal" ? (
              <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-accent" />
            ) : (
              <span aria-hidden className="h-3 w-2 bg-brass" />
            )}
            <span className="text-white/85">
              <span className="font-semibold text-white">
                {e.side === "home" ? match.home : match.away}
              </span>
              {" · "}
              {e.note}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
