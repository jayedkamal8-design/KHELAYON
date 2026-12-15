"use client";

import { useEffect, useState } from "react";
import {
  clockLabel,
  eventMinuteText,
  type FootballState,
  type LiveEvent,
} from "@/lib/footballLive";

export type LivePayload = {
  match: {
    id: string;
    roundLabel: string;
    status: string;
    sport: string;
    tournamentName: string;
    homeName: string;
    awayName: string;
    motmName: string | null;
  };
  events: LiveEvent[];
  serverTime: string;
  state: FootballState | null;
};

const POLL_MS = 5000;

function describe(e: LiveEvent, homeName: string, awayName: string): string | null {
  const team = e.side === "home" ? homeName : e.side === "away" ? awayName : "";
  const who = e.player ?? "Unknown player";
  const m = eventMinuteText(e.minute);
  switch (e.type) {
    case "goal":
      return `${m} Goal for ${team}: ${who}${e.assist ? ` (assist ${e.assist})` : ""}${e.payload.kind === "penalty" ? " (penalty)" : ""}`;
    case "own_goal":
      return `${m} Own goal by ${who} (${team})`;
    case "yellow_card":
      return `${m} Yellow card: ${who} (${team})`;
    case "red_card":
      return `${m} Red card: ${who} (${team})`;
    case "substitution":
      return `${m} Substitution for ${team}: ${who} on, ${e.other ?? "?"} off`;
    default:
      return null;
  }
}

export function LiveScoreboard({
  slug,
  initial,
}: {
  slug: string;
  initial: LivePayload;
}) {
  const [data, setData] = useState<LivePayload>(initial);
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => Date.parse(initial.serverTime));
  const [failed, setFailed] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(() => Date.parse(initial.serverTime));

  const matchId = initial.match.id;
  const finished = data.match.status === "completed";

  // Fetch fresh data every few seconds (paused in a hidden tab, stopped when finished).
  useEffect(() => {
    if (finished) return;
    let stopped = false;
    async function poll() {
      if (document.hidden) return;
      try {
        const res = await fetch(`/api/live/${slug}/${matchId}`, { cache: "no-store" });
        if (!res.ok) throw new Error("bad response");
        const next = (await res.json()) as LivePayload;
        if (stopped) return;
        setData(next);
        setOffset(Date.parse(next.serverTime) - Date.now());
        setUpdatedAt(Date.now());
        setFailed(false);
      } catch {
        if (!stopped) setFailed(true);
      }
    }
    const id = setInterval(poll, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [slug, matchId, finished]);

  // Tick the clock every second between fetches.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(id);
  }, [offset]);

  const s = data.state;
  const { homeName, awayName } = data.match;
  const lines = [...data.events]
    .reverse()
    .map((e) => ({ id: e.id, text: describe(e, homeName, awayName), card: e.type }))
    .filter((l): l is { id: string; text: string; card: string } => l.text !== null);
  const ago = Math.max(0, Math.round((Date.now() + offset - updatedAt) / 1000));

  return (
    <div className="rounded-sm bg-night text-white">
      <div className="flex items-center justify-between gap-3 border-b border-night-line px-4 py-3 text-xs">
        <p className="font-semibold uppercase tracking-widest text-white/70">
          {data.match.tournamentName} · {data.match.roundLabel}
        </p>
        <span
          className={`rounded-sm px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
            data.match.status === "live" ? "bg-accent text-ink" : "bg-white/15 text-white"
          }`}
        >
          {data.match.status === "live"
            ? "Live"
            : data.match.status === "completed"
              ? "Final"
              : "Full-time"}
        </span>
      </div>

      <div className="px-4 py-8 sm:px-6" aria-live="polite">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
          <p className="text-right font-display text-xl font-extrabold uppercase leading-tight sm:text-4xl">
            {homeName}
          </p>
          <p className="font-display text-6xl font-black tabular-nums leading-none sm:text-8xl">
            {s ? s.home : "–"}
            <span className="px-2 text-white/40">–</span>
            {s ? s.away : "–"}
          </p>
          <p className="text-left font-display text-xl font-extrabold uppercase leading-tight sm:text-4xl">
            {awayName}
          </p>
        </div>
        {s && (
          <p className="mt-5 text-center font-display text-2xl font-extrabold text-accent">
            {clockLabel(s, now)}
          </p>
        )}
        {s && s.shootout.homeKicks + s.shootout.awayKicks > 0 && (
          <p className="mt-2 text-center text-sm text-white/80">
            Penalties: {s.shootout.home} – {s.shootout.away}
          </p>
        )}
        {data.match.motmName && (
          <p className="mt-4 text-center text-sm text-white/80">
            Man of the match: <span className="font-semibold text-white">{data.match.motmName}</span>
          </p>
        )}
      </div>

      <ul className="border-t border-night-line px-4 py-2 sm:px-6">
        {lines.length === 0 && (
          <li className="py-3 text-sm text-white/60">No events yet.</li>
        )}
        {lines.map((l) => (
          <li
            key={l.id}
            className="flex items-start gap-3 border-b border-night-line py-2.5 text-sm last:border-b-0"
          >
            <span
              aria-hidden
              className={`mt-1.5 h-2.5 w-2.5 shrink-0 ${
                l.card === "goal" || l.card === "own_goal"
                  ? "rounded-full bg-accent"
                  : l.card === "red_card"
                    ? "bg-danger"
                    : l.card === "yellow_card"
                      ? "bg-brass"
                      : "bg-white/40"
              }`}
            />
            <span className="text-white/90">{l.text}</span>
          </li>
        ))}
      </ul>

      <p className="border-t border-night-line px-4 py-2 text-xs text-white/60 sm:px-6">
        {finished
          ? "This match has finished."
          : failed
            ? "Reconnecting..."
            : `Updates automatically. Last updated ${ago}s ago.`}
      </p>
    </div>
  );
}
