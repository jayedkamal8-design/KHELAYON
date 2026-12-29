"use client";

import { useSyncExternalStore, useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/Button";
import { inputClass, selectClass } from "@/components/dashboard/FormField";
import { idleState, type ActionState } from "@/lib/formState";
import {
  clockLabel,
  currentMinute,
  deriveFootball,
  eventMinuteText,
  isRunning,
  nextPeriods,
  type LiveEvent,
  type MatchSettings,
} from "@/lib/footballLive";
import { addEvent, cancelEvent, claimScoring, finishLiveMatch, pingScoring, saveLineups, undoLastEvent } from "./actions";

export type ConsolePlayer = { id: string; name: string; shirt: number | null; side: "home" | "away" };

export type SideLineup = { starters: string[]; bench: string[] };
export type SideLineups = Record<"home" | "away", SideLineup>;

type Kind = "goal" | "yellow" | "red" | "sub" | "kick";

const KINDS: { value: Kind; label: string }[] = [
  { value: "goal", label: "Goal" },
  { value: "yellow", label: "Yellow card" },
  { value: "red", label: "Red card" },
  { value: "sub", label: "Substitution" },
  { value: "kick", label: "Shootout kick" },
];

// 1-second clock store. The snapshot rounds to the second so it is stable
// between ticks (a useSyncExternalStore requirement).
function subscribeClock(cb: () => void) {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
}
function getClockSecond(): number {
  return Math.floor(Date.now() / 1000) * 1000;
}

function Msg({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={`mt-2 text-sm font-semibold ${state.ok ? "text-success" : "text-danger"}`}
    >
      {state.message}
    </p>
  );
}

function line(e: LiveEvent, home: string, away: string): string {
  const team = e.side === "home" ? home : e.side === "away" ? away : "";
  const who = e.player ?? "Unknown player";
  const m = eventMinuteText(e.minute);
  switch (e.type) {
    case "period": {
      const n = String(e.payload.name ?? "").replace(/_/g, " ");
      return `${n.charAt(0).toUpperCase()}${n.slice(1)}`;
    }
    case "goal":
      return `${m} Goal, ${team}: ${who}${e.assist ? ` (assist ${e.assist})` : ""}${e.payload.kind === "penalty" ? " (penalty)" : ""}`;
    case "own_goal":
      return `${m} Own goal, ${who} (${team})`;
    case "yellow_card":
      return `${m} Yellow card, ${who} (${team})`;
    case "red_card":
      return `${m} Red card, ${who} (${team})`;
    case "substitution":
      return `${m} Substitution, ${team}: ${who} on, ${e.other ?? "?"} off`;
    case "shootout_kick":
      return `${team} penalty kick: ${e.payload.scored === true ? "scored" : "missed"}`;
    default:
      return e.type;
  }
}

export function LiveConsole({
  tournamentId,
  matchId,
  homeName,
  awayName,
  isKnockout,
  players,
  events,
  hasControl,
  otherActive,
  canManage,
  matchStatus,
  serverTime,
  settings,
  publicUrl,
  lineups,
}: {
  tournamentId: string;
  matchId: string;
  homeName: string;
  awayName: string;
  isKnockout: boolean;
  players: ConsolePlayer[];
  events: LiveEvent[];
  hasControl: boolean;
  otherActive: boolean;
  canManage: boolean;
  matchStatus: string;
  serverTime: string;
  settings: MatchSettings;
  publicUrl: string | null;
  lineups: SideLineups;
}) {
  const router = useRouter();
  // The match clock: a 1-second external clock store, anchored to the
  // server timestamp whenever the page refreshes. Pure render, ticking value.
  const localNow = useSyncExternalStore(subscribeClock, getClockSecond, () => 0);
  const [receipt, setReceipt] = useState(() => ({ serverTime, local: localNow }));
  if (receipt.serverTime !== serverTime) setReceipt({ serverTime, local: localNow });
  const now = Date.parse(serverTime) + (localNow - receipt.local);

  const [evState, evAction, evPending] = useActionState<ActionState, FormData>(addEvent, idleState);
  const [undoState, undoAction, undoPending] = useActionState<ActionState, FormData>(undoLastEvent, idleState);
  const [cancelState, cancelAction, cancelPending] = useActionState<ActionState, FormData>(cancelEvent, idleState);
  const [claimState, claimAction, claimPending] = useActionState<ActionState, FormData>(claimScoring, idleState);
  const [finishState, finishAction, finishPending] = useActionState<ActionState, FormData>(finishLiveMatch, idleState);
  const [lineupState, lineupAction, lineupPending] = useActionState<ActionState, FormData>(saveLineups, idleState);

  // Lineup draft (editable until kick-off; the database enforces the lock).
  const [draft, setDraft] = useState<SideLineups>(lineups);

  function assignSlot(side: "home" | "away", playerId: string, slot: "starter" | "bench") {
    setDraft((prev) => {
      const cur = prev[side];
      const wasStarter = cur.starters.includes(playerId);
      const wasBench = cur.bench.includes(playerId);
      let starters = cur.starters.filter((id) => id !== playerId);
      let bench = cur.bench.filter((id) => id !== playerId);
      if (slot === "starter") {
        if (!wasStarter) {
          if (starters.length >= settings.playersPerSide) return prev;
          starters = [...starters, playerId];
        }
      } else if (!wasBench) {
        bench = [...bench, playerId];
      }
      return { ...prev, [side]: { starters, bench } };
    });
  }

  // Every team that has a squad needs at least one starter, or kick-off is refused.
  const lineupCanSave =
    (!players.some((p) => p.side === "home") || draft.home.starters.length > 0) &&
    (!players.some((p) => p.side === "away") || draft.away.starters.length > 0);

  const [kind, setKind] = useState<Kind>("goal");
  const [side, setSide] = useState<"home" | "away">("home");
  const [minute, setMinute] = useState("");
  const [minuteEdited, setMinuteEdited] = useState(false);

  const state = deriveFootball(events);
  const clock = currentMinute(state, now, settings);
  const minuteValue = minuteEdited ? minute : clock === null ? minute : String(clock);
  const sidePlayers = players.filter((p) => p.side === side);
  const periods = nextPeriods(state, isKnockout, settings);
  const live = matchStatus === "live" || matchStatus === "scheduled";

  // Quick tap: one-tap goals (the most frequent event) with a player picker.
  const [quickSide, setQuickSide] = useState<"home" | "away" | null>(null);
  const [canceling, setCanceling] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const quickPlayers = quickSide ? players.filter((p) => p.side === quickSide) : [];

  // Score flash when the score changes.
  const [pop, setPop] = useState<{ side: "home" | "away"; t: number } | null>(null);
  const prevScores = useRef<{ home: number; away: number } | null>(null);
  const popCount = useRef(0);
  useEffect(() => {
    const prev = prevScores.current;
    prevScores.current = { home: state.home, away: state.away };
    if (!prev || (prev.home === state.home && prev.away === state.away)) return;
    popCount.current += 1;
    setPop({ side: state.home > prev.home ? "home" : "away", t: popCount.current });
  }, [state.home, state.away]);
  useEffect(() => {
    if (!pop) return;
    const id = window.setTimeout(() => setPop(null), 1000);
    return () => window.clearTimeout(id);
  }, [pop]);

  function quickGoal(s: "home" | "away", playerId: string) {
    if (clock === null) return;
    const fd = new FormData();
    fd.set("tournamentId", tournamentId);
    fd.set("matchId", matchId);
    fd.set("kind", "goal");
    fd.set("side", s);
    fd.set("minute", String(clock));
    fd.set("player", playerId);
    fd.set("assist", "");
    // Keep the player picker open until the server confirms the event.
    // If saving fails, the scorer can correct the issue and retry.
    evAction(fd);
  }

  function copyViewerLink() {
    if (!publicUrl) return;
    const absolute = new URL(publicUrl, window.location.origin).href;
    void navigator.clipboard.writeText(absolute).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    });
  }

  // Re-sync with the server every 5 seconds (the clock itself is derived).
  useEffect(() => {
    // The active scorer receives fresh server data after each saved action.
    // Poll only read-only viewers; polling the scorer can interrupt quick actions.
    if (!live || hasControl) return;
    const id = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(id);
  }, [router, live, hasControl]);
  // Heartbeat: keeps your control of the match alive.
  useEffect(() => {
    if (!hasControl || !live) return;
    const id = setInterval(() => {
      void pingScoring(matchId);
    }, 30000);
    return () => clearInterval(id);
  }, [hasControl, live, matchId]);
  // After a successful event, let the minute follow the clock again
  // (adjust-during-render pattern).
  const [prevEvState, setPrevEvState] = useState(evState);
  if (prevEvState !== evState) {
    setPrevEvState(evState);
    if (evState.ok) {
      setMinuteEdited(false);
      setQuickSide(null);
    }
  }

  const hidden = (
    <>
      <input type="hidden" name="tournamentId" value={tournamentId} />
      <input type="hidden" name="matchId" value={matchId} />
    </>
  );

  const timeline = [...events].reverse();

  return (
    <div className="space-y-8">
      {/* Scoreboard */}
      <section className="rounded-sm bg-night p-5 text-white" aria-label="Current score">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="text-right">
            <p className="font-display text-xl font-extrabold uppercase leading-tight sm:text-3xl">{homeName}</p>
            {state.goals.some((g) => g.scoringSide === "home") && (
              <ul className="mt-2 space-y-0.5 text-xs text-white/60">
                {state.goals
                  .filter((g) => g.scoringSide === "home")
                  .slice()
                  .reverse()
                  .map((g) => (
                    <li key={g.id}>
                      {eventMinuteText(g.minute)} {g.player ?? "Unknown player"}
                      {g.kind === "penalty" ? " (P)" : g.kind === "own_goal" ? " (OG)" : ""}
                    </li>
                  ))}
              </ul>
            )}
          </div>
          <p className="font-display text-6xl font-black tabular-nums leading-none sm:text-7xl">
            <span key={pop?.t ?? "h"} className={pop?.side === "home" ? "score-pop" : ""}>
              {state.home}
            </span>
            <span className="px-2 text-white/40">–</span>
            <span key={`${pop?.t ?? "a"}-a`} className={pop?.side === "away" ? "score-pop" : ""}>
              {state.away}
            </span>
          </p>
          <div className="text-left">
            <p className="font-display text-xl font-extrabold uppercase leading-tight sm:text-3xl">{awayName}</p>
            {state.goals.some((g) => g.scoringSide === "away") && (
              <ul className="mt-2 space-y-0.5 text-xs text-white/60">
                {state.goals
                  .filter((g) => g.scoringSide === "away")
                  .slice()
                  .reverse()
                  .map((g) => (
                    <li key={g.id}>
                      {eventMinuteText(g.minute)} {g.player ?? "Unknown player"}
                      {g.kind === "penalty" ? " (P)" : g.kind === "own_goal" ? " (OG)" : ""}
                    </li>
                  ))}
              </ul>
            )}
          </div>
        </div>
        <p className="mt-4 text-center font-display text-2xl font-extrabold text-accent">
          {clockLabel(state, now, settings)}
        </p>
        {state.shootout.homeKicks + state.shootout.awayKicks > 0 && (
          <p className="mt-1 text-center text-sm text-white/80">
            Penalties: {state.shootout.home} – {state.shootout.away}
          </p>
        )}
        <div className="mt-4 flex items-center justify-center gap-3">
          {publicUrl ? (
            <button
              type="button"
              onClick={copyViewerLink}
              className="rounded-sm border border-white/25 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white/85 hover:border-white/50"
            >
              {copied ? "Link copied" : "Copy viewer link"}
            </button>
          ) : (
            <p className="text-xs text-white/50">
              Publish the tournament to get a shareable public page for this match.
            </p>
          )}
        </div>
      </section>

      {/* Quick tap: one-tap goals */}
      {live && hasControl && state.started && isRunning(state.period) && clock !== null && (
        <section aria-label="Quick goals" className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={evPending}
            onClick={() => {
              if (players.some((p) => p.side === "home")) setQuickSide("home");
              else quickGoal("home", "");
            }}
            className="rounded-sm bg-ink px-4 py-5 text-left text-white hover:bg-ink-2 disabled:opacity-50"
          >
            <span className="block text-xs font-bold uppercase tracking-widest text-white/60">
              Tap to score · {clock}&apos;
            </span>
            <span className="mt-1 block font-display text-2xl font-black uppercase leading-tight">
              + {homeName}
            </span>
          </button>
          <button
            type="button"
            disabled={evPending}
            onClick={() => {
              if (players.some((p) => p.side === "away")) setQuickSide("away");
              else quickGoal("away", "");
            }}
            className="rounded-sm bg-accent px-4 py-5 text-left text-ink hover:opacity-90 disabled:opacity-50"
          >
            <span className="block text-xs font-bold uppercase tracking-widest text-ink/70">
              Tap to score · {clock}&apos;
            </span>
            <span className="mt-1 block font-display text-2xl font-black uppercase leading-tight">
              + {awayName}
            </span>
          </button>
        </section>
      )}

      {evPending && (
        <p className="text-sm font-semibold text-ink-2" role="status">Saving match event…</p>
      )}
      <Msg state={evState} />

      {/* Control */}
      {live && !hasControl && (
        <section className="border border-line bg-surface p-5">
          <h2 className="font-semibold">You are not in control of scoring</h2>
          <p className="mt-1 max-w-xl text-sm text-ink-2">
            {otherActive
              ? "Another scorer is entering this match right now. Only one person can score at a time."
              : "Take control to start entering events for this match."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <form action={claimAction}>
              {hidden}
              <input type="hidden" name="force" value="0" />
              <Button type="submit" variant="accent" disabled={claimPending}>
                {claimPending ? "Taking control..." : "Take control"}
              </Button>
            </form>
            {otherActive && (
              <form action={claimAction}>
                {hidden}
                <input type="hidden" name="force" value="1" />
                <Button type="submit" variant="secondary" disabled={claimPending}>
                  Take over now (owner or manager)
                </Button>
              </form>
            )}
          </div>
          <Msg state={claimState} />
        </section>
      )}

      {live && hasControl && (
        <>
          {/* Lineups: required before kick-off */}
          {state.period === "not_started" && (
            <section aria-labelledby="lineups" className="border border-line bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="lineups" className="font-semibold">
                  Lineups — set before kick-off
                </h2>
                <p className="text-xs text-muted">Max {settings.playersPerSide} starters per side</p>
              </div>
              <div className="mt-4 grid gap-6 sm:grid-cols-2">
                {(["home", "away"] as const).map((side) => {
                  const teamPlayers = players.filter((p) => p.side === side);
                  const d = draft[side];
                  return (
                    <div key={side}>
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-sm font-bold uppercase tracking-wide">
                          {side === "home" ? homeName : awayName}
                        </h3>
                        <span className="text-xs text-muted">
                          {d.starters.length}/{settings.playersPerSide} starters
                        </span>
                      </div>
                      {teamPlayers.length === 0 ? (
                        <p className="mt-2 text-sm text-muted">
                          No squad — kick-off does not need a lineup for this team.
                        </p>
                      ) : (
                        <ul className="mt-2 space-y-1.5">
                          {teamPlayers.map((p) => {
                            const isS = d.starters.includes(p.id);
                            const isB = d.bench.includes(p.id);
                            const starterFull = !isS && d.starters.length >= settings.playersPerSide;
                            return (
                              <li
                                key={p.id}
                                className="flex items-center gap-2 rounded-sm border border-line px-2 py-1.5"
                              >
                                <span className="w-7 shrink-0 text-center font-display font-black tabular-nums">
                                  {p.shirt ?? "–"}
                                </span>
                                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.name}</span>
                                <button
                                  type="button"
                                  aria-pressed={isS}
                                  aria-label={`${isS ? "Remove" : "Set"} ${p.name} as starter`}
                                  disabled={lineupPending || starterFull}
                                  onClick={() => assignSlot(side, p.id, "starter")}
                                  className={`h-8 shrink-0 rounded-sm px-2 text-xs font-bold disabled:opacity-40 ${
                                    isS ? "bg-ink text-white" : "border border-line text-ink-2"
                                  }`}
                                >
                                  Start
                                </button>
                                <button
                                  type="button"
                                  aria-pressed={isB}
                                  aria-label={`${isB ? "Remove" : "Set"} ${p.name} on bench`}
                                  disabled={lineupPending}
                                  onClick={() => assignSlot(side, p.id, "bench")}
                                  className={`h-8 shrink-0 rounded-sm px-2 text-xs font-bold disabled:opacity-40 ${
                                    isB ? "bg-ink text-white" : "border border-line text-ink-2"
                                  }`}
                                >
                                  Bench
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
              <form action={lineupAction} className="mt-5 flex flex-wrap items-center gap-3">
                {hidden}
                <input type="hidden" name="homeStarters" value={JSON.stringify(draft.home.starters)} readOnly />
                <input type="hidden" name="homeBench" value={JSON.stringify(draft.home.bench)} readOnly />
                <input type="hidden" name="awayStarters" value={JSON.stringify(draft.away.starters)} readOnly />
                <input type="hidden" name="awayBench" value={JSON.stringify(draft.away.bench)} readOnly />
                <Button type="submit" variant="accent" disabled={lineupPending || !lineupCanSave}>
                  {lineupPending ? "Saving..." : "Save lineups"}
                </Button>
                <p className="text-xs text-muted">
                  {lineupCanSave
                    ? "Tap Start or Bench for each player. Save, then kick off."
                    : "Each team with a squad needs at least one starter."}
                </p>
              </form>
              <Msg state={lineupState} />
            </section>
          )}

          {/* Match flow */}
          <section aria-labelledby="flow" className="border border-line bg-surface p-5">
            <h2 id="flow" className="font-semibold">Match flow</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {periods.length === 0 && (
                <p className="text-sm text-ink-2">
                  {state.period === "full_time" || state.period === "shootout"
                    ? "The match has ended. Finish it below."
                    : "No further steps."}
                </p>
              )}
              {periods.map((p) => (
                <form key={p.name} action={evAction}>
                  {hidden}
                  <input type="hidden" name="kind" value="period" />
                  <input type="hidden" name="periodName" value={p.name} />
                  <Button type="submit" variant={p.name === "first_half" ? "accent" : "primary"} disabled={evPending}>
                    {p.label}
                  </Button>
                </form>
              ))}
            </div>
          </section>

          {/* Add event */}
          {state.started && (
            <section aria-labelledby="add" className="border border-line bg-surface p-5">
              <h2 id="add" className="font-semibold">Record an event</h2>
              <form action={evAction} className="mt-4 space-y-5">
                {hidden}
                <input type="hidden" name="kind" value={kind} />
                <input type="hidden" name="side" value={side} />

                <div className="flex flex-wrap gap-2" role="group" aria-label="Event type">
                  {KINDS.map((k) => (
                    <button
                      key={k.value}
                      type="button"
                      onClick={() => setKind(k.value)}
                      aria-pressed={kind === k.value}
                      className={`h-10 rounded-sm border px-3 text-sm font-semibold ${
                        kind === k.value ? "border-ink bg-ink text-white" : "border-line bg-surface"
                      }`}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3" role="group" aria-label="Team">
                  {(["home", "away"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSide(s)}
                      aria-pressed={side === s}
                      className={`h-12 rounded-sm border px-3 text-sm font-bold ${
                        side === s ? "border-accent bg-accent text-ink" : "border-line bg-surface"
                      }`}
                    >
                      {s === "home" ? homeName : awayName}
                    </button>
                  ))}
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <label className="text-sm font-semibold">
                    Minute
                    <input
                      name="minute"
                      type="text"
                      inputMode="numeric"
                      value={minuteValue}
                      onChange={(e) => {
                        setMinute(e.target.value);
                        setMinuteEdited(true);
                      }}
                      className={`${inputClass} mt-1.5`}
                    />
                  </label>

                  {kind !== "kick" && (
                    <label className="text-sm font-semibold">
                      {kind === "sub" ? "Player coming on" : kind === "goal" ? "Scorer" : "Player"}
                      <select name="player" defaultValue="" className={`${selectClass} mt-1.5`}>
                        <option value="">{kind === "goal" ? "Unknown" : "Choose..."}</option>
                        {sidePlayers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.shirt !== null ? `#${p.shirt} ` : ""}
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {kind === "goal" && (
                    <label className="text-sm font-semibold">
                      Assist (optional)
                      <select name="assist" defaultValue="" className={`${selectClass} mt-1.5`}>
                        <option value="">None</option>
                        {sidePlayers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.shirt !== null ? `#${p.shirt} ` : ""}
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {kind === "sub" && (
                    <label className="text-sm font-semibold">
                      Player going off
                      <select name="other" defaultValue="" className={`${selectClass} mt-1.5`}>
                        <option value="">Choose...</option>
                        {sidePlayers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.shirt !== null ? `#${p.shirt} ` : ""}
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {kind === "kick" && (
                    <label className="text-sm font-semibold">
                      Result
                      <select name="scored" defaultValue="yes" className={`${selectClass} mt-1.5`}>
                        <option value="yes">Scored</option>
                        <option value="no">Missed or saved</option>
                      </select>
                    </label>
                  )}
                </div>

                {kind === "goal" && (
                  <div className="flex flex-wrap gap-6 text-sm font-semibold">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" name="penalty" /> Penalty
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" name="ownGoal" /> Own goal (pick the scorer from the team that scored it)
                    </label>
                  </div>
                )}

                <Button type="submit" variant="accent" disabled={evPending}>
                  {evPending ? "Saving..." : "Add event"}
                </Button>
              </form>
            </section>
          )}
        </>
      )}

      {/* Timeline */}
      <section aria-labelledby="timeline">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="timeline" className="text-xs font-semibold uppercase tracking-widest text-muted">
            Events
          </h2>
          {live && hasControl && events.length > 0 && (
            <form action={undoAction}>
              {hidden}
              <Button type="submit" variant="secondary" disabled={undoPending}>
                {undoPending ? "Undoing..." : "Undo last event"}
              </Button>
            </form>
          )}
        </div>
        <Msg state={undoState} />
        <Msg state={cancelState} />
        {timeline.length === 0 ? (
          <p className="mt-3 border-t border-ink/20 py-4 text-sm text-ink-2">No events yet.</p>
        ) : (
          <ul className="mt-2 border-t border-ink/20">
            {timeline.map((e) => (
              <li key={e.id} className="border-b border-line py-2.5 text-sm">
                {e.voidedAt ? (
                  <div>
                    <p className="text-ink-2 line-through">{line(e, homeName, awayName)}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      Cancelled{e.voidReason ? ` · reason: ${e.voidReason}` : ""}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                    <p>{line(e, homeName, awayName)}</p>
                    {canManage && (e.type === "goal" || e.type === "own_goal") && canceling !== e.id && (
                      <button
                        type="button"
                        onClick={() => setCanceling(e.id)}
                        className="shrink-0 text-xs font-semibold underline"
                      >
                        Cancel goal
                      </button>
                    )}
                    {canManage && (e.type === "goal" || e.type === "own_goal") && canceling === e.id && (
                      <form action={cancelAction} className="w-full border-t border-line pt-2">
                        <input type="hidden" name="tournamentId" value={tournamentId} />
                        <input type="hidden" name="matchId" value={matchId} />
                        <input type="hidden" name="eventId" value={e.id} />
                        <p className="text-xs font-semibold text-ink-2">
                          Cancel this goal? It stays on the record as cancelled and the score is
                          recalculated immediately.
                        </p>
                        <label className="mt-2 block text-xs font-semibold text-muted">
                          Reason (optional)
                          <input
                            name="reason"
                            maxLength={200}
                            placeholder="e.g. wrong scorer, ball had gone out"
                            className={inputClass + " mt-1"}
                          />
                        </label>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Button
                            type="submit"
                            variant="primary"
                            disabled={cancelPending}
                          >
                            {cancelPending ? "Cancelling..." : "Cancel goal"}
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setCanceling(null)}
                          >
                            Keep it
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Finish — whoever controls scoring can save the result for review
          (the database only lets an assigned scorer or the organizer write
          an unconfirmed result); confirming is tournament owner/manager
          only. The database is the final authority for both. */}
      {live && hasControl && state.started && (
        <section aria-labelledby="finish" className="border border-line bg-surface p-5">
          <h2 id="finish" className="font-semibold">Finish the match</h2>
          <p className="mt-1 max-w-xl text-sm text-ink-2">
            The result is worked out from the events above: {state.home}–{state.away}
            {state.reachedExtraTime ? " after extra time" : ""}. Saving it for review lets
            the tournament owner or manager confirm it. A wrong goal can be cancelled from
            the timeline above with a reason; it stays on the record as cancelled.
          </p>
          <form action={finishAction} className="mt-4 flex flex-wrap gap-2">
            {hidden}
            <Button type="submit" name="intent" value="save" variant="secondary" disabled={finishPending}>
              {finishPending ? "Saving..." : "Finish and save for review"}
            </Button>
            {canManage && (
              <Button type="submit" name="intent" value="confirm" variant="accent" disabled={finishPending}>
                Finish and confirm
              </Button>
            )}
          </form>
          <Msg state={finishState} />
        </section>
      )}

      {/* Scorer picker for quick-tap goals */}
      {quickSide && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Choose the scorer"
          onClick={() => setQuickSide(null)}
        >
          <div
            className="w-full max-w-md rounded-t-sm bg-surface p-4 sm:rounded-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-semibold">
                Who scored? {eventMinuteText(clock)}
              </h3>
              <button
                type="button"
                onClick={() => setQuickSide(null)}
                className="text-sm font-semibold underline"
              >
                Cancel
              </button>
            </div>
            <p className="mt-0.5 text-xs text-muted">
              {quickSide === "home" ? homeName : awayName}
            </p>
            <ul className="mt-3 max-h-[60vh] space-y-2 overflow-auto">
              <li>
                <button
                  type="button"
                  disabled={evPending}
                  onClick={() => quickGoal(quickSide, "")}
                  className="h-12 w-full rounded-sm border border-line px-4 text-left text-sm font-semibold text-muted hover:border-ink disabled:opacity-50"
                >
                  No scorer recorded
                </button>
              </li>
              {quickPlayers.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={evPending}
                    onClick={() => quickGoal(quickSide, p.id)}
                    className="flex h-14 w-full items-center gap-3 rounded-sm border border-line px-4 text-left hover:border-ink disabled:opacity-50"
                  >
                    <span className="w-8 shrink-0 font-display text-lg font-black tabular-nums">
                      {p.shirt ?? "–"}
                    </span>
                    <span className="font-semibold">{p.name}</span>
                  </button>
                </li>
              ))}
              {quickPlayers.length === 0 && (
                <li className="text-sm text-muted">No squad players for this team yet.</li>
              )}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
