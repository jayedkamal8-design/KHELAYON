"use client";

import { useEffect, useRef, useState } from "react";
import {
  clockLabel,
  eventMinuteText,
  type FootballState,
  type LiveEvent,
  type MatchSettings,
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
  settings: MatchSettings;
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

function ShareButton() {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = window.location.href;
    const nav = navigator as Navigator & { share?: (d: { title: string; url: string }) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({ title: "Live score on Khelayon", url });
        return;
      } catch {
        /* cancelled — fall through to copy */
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  }
  return (
    <button
      type="button"
      onClick={() => void share()}
      className="rounded-sm border border-white/25 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white/85 hover:border-white/50"
    >
      {copied ? "Link copied" : "Share"}
    </button>
  );
}

function GoalAlertsButton({
  on,
  onToggle,
  homeName,
  awayName,
  getScores,
}: {
  on: boolean;
  onToggle: (v: boolean) => void;
  homeName: string;
  awayName: string;
  getScores: () => { home: number; away: number } | null;
}) {
  const [note, setNote] = useState<string | null>(null);
  const supported = typeof window !== "undefined" && "Notification" in window;

  async function toggle() {
    if (!supported) {
      setNote("This browser cannot show alerts.");
      return;
    }
    if (on) {
      onToggle(false);
      setNote(null);
      return;
    }
    let perm = Notification.permission;
    if (perm === "default") perm = await Notification.requestPermission();
    if (perm === "granted") {
      onToggle(true);
      setNote(null);
      try {
        const s = getScores();
        new Notification(`Goal alerts on — ${homeName}${s ? ` ${s.home}–${s.away}` : ""} ${awayName}`, {
          tag: "khelayon-alerts",
        });
      } catch {
        /* notification construction failed; alerts still armed for the next goal */
      }
    } else {
      setNote("Alerts are blocked in your browser settings.");
    }
  }

  return (
    <span className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => void toggle()}
        aria-pressed={on}
        className={`rounded-sm border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${
          on ? "border-accent bg-accent text-ink" : "border-white/25 text-white/85 hover:border-white/50"
        }`}
      >
        {on ? "🔔 Alerts on" : "🔔 Goal alerts"}
      </button>
      {note && <span className="sr-only">{note}</span>}
    </span>
  );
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
  const [pop, setPop] = useState<{ side: "home" | "away"; t: number } | null>(null);
  const [alertsOn, setAlertsOn] = useState(false);
  const prevScores = useRef<{ home: number; away: number } | null>(null);
  const popCount = useRef(0);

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
  const homeScore = s?.home ?? null;
  const awayScore = s?.away ?? null;

  // Goal animation + optional desktop notification when the score changes.
  useEffect(() => {
    if (homeScore === null || awayScore === null) return;
    const prev = prevScores.current;
    prevScores.current = { home: homeScore, away: awayScore };
    if (!prev || (prev.home === homeScore && prev.away === awayScore)) return;
    const side = homeScore > prev.home ? "home" : "away";
    popCount.current += 1;
    setPop({ side, t: popCount.current });
    if (alertsOn && typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        new Notification(`GOAL! ${homeName} ${homeScore}–${awayScore} ${awayName}`, {
          tag: "khelayon-goal",
        });
      } catch {
        /* ignore */
      }
    }
  }, [homeScore, awayScore, homeName, awayName, alertsOn]);

  // Auto-clear the goal flash after a moment.
  useEffect(() => {
    if (!pop) return;
    const id = window.setTimeout(() => setPop(null), 1000);
    return () => window.clearTimeout(id);
  }, [pop]);

  const lines = [...data.events]
    .reverse()
    .map((e) => ({ id: e.id, text: describe(e, homeName, awayName), card: e.type }))
    .filter((l): l is { id: string; text: string; card: string } => l.text !== null);
  const ago = Math.max(0, Math.round((now - updatedAt) / 1000));

  const goals = (side: "home" | "away") =>
    (s?.goals ?? []).filter((g) => g.scoringSide === side).slice().reverse();

  const statusLabel =
    data.match.status === "live"
      ? "Live"
      : data.match.status === "completed"
        ? "Final"
        : data.match.status === "scheduled"
          ? "Scheduled"
          : "Full-time";

  return (
    <div className="rounded-sm bg-night text-white">
      <div className="flex items-center justify-between gap-3 border-b border-night-line px-4 py-3 text-xs">
        <p className="font-semibold uppercase tracking-widest text-white/70">
          {data.match.tournamentName} · {data.match.roundLabel}
        </p>
        <span className="flex items-center gap-2">
          <ShareButton />
          <GoalAlertsButton
            on={alertsOn}
            onToggle={setAlertsOn}
            homeName={homeName}
            awayName={awayName}
            getScores={() => (s ? { home: s.home, away: s.away } : null)}
          />
          <span
            className={`rounded-sm px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
              data.match.status === "live" ? "bg-accent text-ink" : "bg-white/15 text-white"
            }`}
          >
            {statusLabel}
          </span>
        </span>
      </div>

      <div className="px-4 py-8 sm:px-6" aria-live="polite">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
          <div className="text-right">
            <p className="font-display text-xl font-extrabold uppercase leading-tight sm:text-4xl">
              {homeName}
            </p>
            {s && goals("home").length > 0 && (
              <ul className="mt-2 space-y-0.5 text-xs text-white/60 sm:text-sm">
                {goals("home").map((g) => (
                  <li key={g.id}>
                    {eventMinuteText(g.minute)} {g.player ?? "Unknown player"}
                    {g.kind === "penalty" ? " (P)" : g.kind === "own_goal" ? " (OG)" : ""}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="font-display text-6xl font-black tabular-nums leading-none sm:text-8xl">
            <span key={pop?.t ?? "h"} className={pop?.side === "home" ? "score-pop" : ""}>
              {s ? s.home : "–"}
            </span>
            <span className="px-2 text-white/40">–</span>
            <span key={`${pop?.t ?? "a"}-a`} className={pop?.side === "away" ? "score-pop" : ""}>
              {s ? s.away : "–"}
            </span>
          </p>
          <div className="text-left">
            <p className="font-display text-xl font-extrabold uppercase leading-tight sm:text-4xl">
              {awayName}
            </p>
            {s && goals("away").length > 0 && (
              <ul className="mt-2 space-y-0.5 text-xs text-white/60 sm:text-sm">
                {goals("away").map((g) => (
                  <li key={g.id}>
                    {eventMinuteText(g.minute)} {g.player ?? "Unknown player"}
                    {g.kind === "penalty" ? " (P)" : g.kind === "own_goal" ? " (OG)" : ""}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {s && (
          <p className="mt-5 text-center font-display text-2xl font-extrabold text-accent">
            {clockLabel(s, now, data.settings)}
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
        {lines.map((l, i) => (
          <li
            key={l.id}
            className={`flex items-start gap-3 border-b border-night-line px-1 py-2.5 text-sm last:border-b-0 ${
              i === 0 ? "event-in" : ""
            } ${
              i === 0 && l.card === "yellow_card"
                ? "card-flash"
                : i === 0 && l.card === "red_card"
                  ? "card-flash-red"
                  : ""
            }`}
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
