"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/Button";
import { inputClass } from "@/components/dashboard/FormField";
import { idleState, type ActionState } from "@/lib/formState";
import {
  clockLabel,
  currentMinute,
  deriveFootball,
  eventMinuteText,
  nextPeriods,
  type LiveEvent,
} from "@/lib/footballLive";
import { addEvent, claimScoring, finishLiveMatch, pingScoring, undoLastEvent } from "./actions";

export type ConsolePlayer = { id: string; name: string; shirt: number | null; side: "home" | "away" };

type Kind = "goal" | "yellow" | "red" | "sub" | "kick";

const KINDS: { value: Kind; label: string }[] = [
  { value: "goal", label: "Goal" },
  { value: "yellow", label: "Yellow card" },
  { value: "red", label: "Red card" },
  { value: "sub", label: "Substitution" },
  { value: "kick", label: "Shootout kick" },
];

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
  matchStatus,
  serverTime,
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
  matchStatus: string;
  serverTime: string;
}) {
  const router = useRouter();
  const [now, setNow] = useState(() => Date.parse(serverTime));
  const [offset, setOffset] = useState(0);

  const [evState, evAction, evPending] = useActionState<ActionState, FormData>(addEvent, idleState);
  const [undoState, undoAction, undoPending] = useActionState<ActionState, FormData>(undoLastEvent, idleState);
  const [claimState, claimAction, claimPending] = useActionState<ActionState, FormData>(claimScoring, idleState);
  const [finishState, finishAction, finishPending] = useActionState<ActionState, FormData>(finishLiveMatch, idleState);

  const [kind, setKind] = useState<Kind>("goal");
  const [side, setSide] = useState<"home" | "away">("home");
  const [minute, setMinute] = useState("");
  const [minuteEdited, setMinuteEdited] = useState(false);

  const state = deriveFootball(events);
  const clock = currentMinute(state, now);
  const minuteValue = minuteEdited ? minute : clock === null ? minute : String(clock);
  const sidePlayers = players.filter((p) => p.side === side);
  const periods = nextPeriods(state, isKnockout);
  const live = matchStatus === "live" || matchStatus === "scheduled";

  // Re-sync with the server every 5 seconds and sync the clock.
  useEffect(() => {
    setOffset(Date.parse(serverTime) - Date.now());
  }, [serverTime]);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(id);
  }, [offset]);
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(id);
  }, [router, live]);
  // Heartbeat: keeps your control of the match alive.
  useEffect(() => {
    if (!hasControl || !live) return;
    const id = setInterval(() => {
      void pingScoring(matchId);
    }, 30000);
    return () => clearInterval(id);
  }, [hasControl, live, matchId]);
  // After a successful event, let the minute follow the clock again.
  useEffect(() => {
    if (evState.ok) setMinuteEdited(false);
  }, [evState]);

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
          <p className="text-right font-display text-xl font-extrabold uppercase leading-tight sm:text-3xl">{homeName}</p>
          <p className="font-display text-6xl font-black tabular-nums leading-none sm:text-7xl">
            {state.home}
            <span className="px-2 text-white/40">–</span>
            {state.away}
          </p>
          <p className="text-left font-display text-xl font-extrabold uppercase leading-tight sm:text-3xl">{awayName}</p>
        </div>
        <p className="mt-4 text-center font-display text-2xl font-extrabold text-accent">
          {clockLabel(state, now)}
        </p>
        {state.shootout.homeKicks + state.shootout.awayKicks > 0 && (
          <p className="mt-1 text-center text-sm text-white/80">
            Penalties: {state.shootout.home} – {state.shootout.away}
          </p>
        )}
      </section>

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
                      <select name="player" defaultValue="" className={`${inputClass} mt-1.5`}>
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
                      <select name="assist" defaultValue="" className={`${inputClass} mt-1.5`}>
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
                      <select name="other" defaultValue="" className={`${inputClass} mt-1.5`}>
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
                      <select name="scored" defaultValue="yes" className={`${inputClass} mt-1.5`}>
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

          <Msg state={evState} />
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
        {timeline.length === 0 ? (
          <p className="mt-3 border-t border-ink/20 py-4 text-sm text-ink-2">No events yet.</p>
        ) : (
          <ul className="mt-2 border-t border-ink/20">
            {timeline.map((e) => (
              <li key={e.id} className="border-b border-line py-2.5 text-sm">
                {line(e, homeName, awayName)}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Finish */}
      {live && hasControl && state.started && (
        <section aria-labelledby="finish" className="border border-line bg-surface p-5">
          <h2 id="finish" className="font-semibold">Finish the match</h2>
          <p className="mt-1 max-w-xl text-sm text-ink-2">
            The result is worked out from the events above: {state.home}–{state.away}
            {state.reachedExtraTime ? " after extra time" : ""}. Saving it for review lets
            the tournament owner or manager confirm it. Events cannot be changed afterwards.
          </p>
          <form action={finishAction} className="mt-4 flex flex-wrap gap-2">
            {hidden}
            <Button type="submit" name="intent" value="save" variant="secondary" disabled={finishPending}>
              {finishPending ? "Saving..." : "Finish and save for review"}
            </Button>
            <Button type="submit" name="intent" value="confirm" variant="accent" disabled={finishPending}>
              Finish and confirm
            </Button>
          </form>
          <Msg state={finishState} />
        </section>
      )}
    </div>
  );
}
