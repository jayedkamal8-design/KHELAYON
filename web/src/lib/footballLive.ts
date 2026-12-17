// Football live scoring logic. The SCORE is always calculated from the events
// (never typed in), so a scoreboard can never disagree with what happened.

import { emptyResultInput, type ResultInput } from "./resultRules";

export type LiveEvent = {
  id: string;
  seq: number;
  type: string;
  side: "home" | "away" | null;
  minute: number | null;
  player: string | null;
  shirt: number | null;
  assist: string | null;
  other: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
  // A cancelled (voided) event stays in the timeline for history but never
  // counts towards the score, the winner or the period state.
  voidedAt: string | null;
  voidReason: string | null;
};

export type Period =
  | "not_started"
  | "first_half"
  | "half_time"
  | "second_half"
  | "full_time"
  | "extra_first"
  | "extra_break"
  | "extra_second"
  | "shootout";

export type GoalLine = {
  id: string;
  minute: number | null;
  scoringSide: "home" | "away";
  player: string | null;
  assist: string | null;
  kind: "goal" | "penalty" | "own_goal";
};

export type CardLine = {
  id: string;
  minute: number | null;
  side: "home" | "away";
  player: string | null;
  card: "yellow" | "red";
};

export type FootballState = {
  home: number;
  away: number;
  period: Period;
  periodStartedAt: string | null;
  started: boolean;
  reachedExtraTime: boolean;
  goals: GoalLine[];
  cards: CardLine[];
  substitutions: { id: string; minute: number | null; side: "home" | "away"; on: string | null; off: string | null }[];
  yellow: { home: number; away: number };
  red: { home: number; away: number };
  shootout: {
    home: number;
    away: number;
    homeKicks: number;
    awayKicks: number;
    kicks: { id: string; side: "home" | "away"; scored: boolean }[];
  };
};

const RUNNING: Period[] = ["first_half", "second_half", "extra_first", "extra_second"];

// Per-tournament match settings (from tournaments.match_minutes / extra_time_minutes).
// Nothing about the clock is hard-coded: halves split the configured length.
export type MatchSettings = {
  matchMinutes: number;
  extraTimeMinutes: number;
  playersPerSide: number;
};

export const DEFAULT_SETTINGS: MatchSettings = {
  matchMinutes: 90,
  extraTimeMinutes: 0,
  playersPerSide: 11,
};

function periodBases(s: MatchSettings): Partial<Record<Period, number>> {
  const half = Math.floor(s.matchMinutes / 2);
  return {
    first_half: 0,
    second_half: half,
    extra_first: s.matchMinutes,
    extra_second: s.matchMinutes + Math.floor(s.extraTimeMinutes / 2),
  };
}

const PERIOD_NAMES: Period[] = [
  "first_half",
  "half_time",
  "second_half",
  "full_time",
  "extra_first",
  "extra_break",
  "extra_second",
  "shootout",
];

const other = (s: "home" | "away"): "home" | "away" => (s === "home" ? "away" : "home");

export function deriveFootball(allEvents: LiveEvent[]): FootballState {
  // Cancelled events are history, not play: exclude them from the maths.
  const events = allEvents.filter((e) => !e.voidedAt);
  const state: FootballState = {
    home: 0,
    away: 0,
    period: "not_started",
    periodStartedAt: null,
    started: false,
    reachedExtraTime: false,
    goals: [],
    cards: [],
    substitutions: [],
    yellow: { home: 0, away: 0 },
    red: { home: 0, away: 0 },
    shootout: { home: 0, away: 0, homeKicks: 0, awayKicks: 0, kicks: [] },
  };

  for (const e of [...events].sort((a, b) => a.seq - b.seq)) {
    if (e.type === "period") {
      const name = e.payload.name as Period;
      if (PERIOD_NAMES.includes(name)) {
        state.period = name;
        state.periodStartedAt = e.createdAt;
        state.started = true;
        if (name === "extra_first") state.reachedExtraTime = true;
      }
      continue;
    }
    if (!e.side) continue;

    if (e.type === "goal") {
      state[e.side]++;
      state.goals.push({
        id: e.id,
        minute: e.minute,
        scoringSide: e.side,
        player: e.player,
        assist: e.assist,
        kind: e.payload.kind === "penalty" ? "penalty" : "goal",
      });
    } else if (e.type === "own_goal") {
      const scoring = other(e.side); // the player's own team concedes
      state[scoring]++;
      state.goals.push({
        id: e.id,
        minute: e.minute,
        scoringSide: scoring,
        player: e.player,
        assist: null,
        kind: "own_goal",
      });
    } else if (e.type === "yellow_card") {
      state.yellow[e.side]++;
      state.cards.push({ id: e.id, minute: e.minute, side: e.side, player: e.player, card: "yellow" });
    } else if (e.type === "red_card") {
      state.red[e.side]++;
      state.cards.push({ id: e.id, minute: e.minute, side: e.side, player: e.player, card: "red" });
    } else if (e.type === "substitution") {
      state.substitutions.push({ id: e.id, minute: e.minute, side: e.side, on: e.player, off: e.other });
    } else if (e.type === "shootout_kick") {
      const scored = e.payload.scored === true;
      state.shootout.kicks.push({ id: e.id, side: e.side, scored });
      if (e.side === "home") {
        state.shootout.homeKicks++;
        if (scored) state.shootout.home++;
      } else {
        state.shootout.awayKicks++;
        if (scored) state.shootout.away++;
      }
    }
  }
  return state;
}

export function isRunning(period: Period): boolean {
  return RUNNING.includes(period);
}

// 1-based minute in progress (the 45th minute is 44:00 to 44:59).
export function currentMinute(
  state: FootballState,
  nowMs: number,
  settings: MatchSettings = DEFAULT_SETTINGS
): number | null {
  if (!isRunning(state.period) || !state.periodStartedAt) return null;
  const base = periodBases(settings)[state.period] ?? 0;
  const elapsed = Math.max(0, nowMs - new Date(state.periodStartedAt).getTime());
  return base + Math.floor(elapsed / 60000) + 1;
}

function minuteText(minute: number, period: Period, s: MatchSettings): string {
  const half = Math.floor(s.matchMinutes / 2);
  const limits: Partial<Record<Period, number>> = {
    first_half: half,
    second_half: s.matchMinutes,
    extra_first: s.matchMinutes + Math.floor(s.extraTimeMinutes / 2),
    extra_second: s.matchMinutes + s.extraTimeMinutes,
  };
  const limit = limits[period];
  return limit !== undefined && minute > limit
    ? `${limit}+${minute - limit}'`
    : `${minute}'`;
}

export function clockLabel(
  state: FootballState,
  nowMs: number,
  settings: MatchSettings = DEFAULT_SETTINGS
): string {
  switch (state.period) {
    case "not_started":
      return "Not started";
    case "half_time":
      return "Half-time";
    case "full_time":
      return "Full-time";
    case "extra_break":
      return "Extra-time break";
    case "shootout":
      return "Penalty shootout";
    default: {
      const m = currentMinute(state, nowMs, settings);
      return m === null ? "" : minuteText(m, state.period, settings);
    }
  }
}

export function eventMinuteText(minute: number | null): string {
  return minute === null ? "" : `${minute}'`;
}

export function nextPeriods(
  state: FootballState,
  isKnockout: boolean,
  settings: MatchSettings = DEFAULT_SETTINGS
): { name: Period; label: string }[] {
  const level = state.home === state.away;
  switch (state.period) {
    case "not_started":
      return [{ name: "first_half", label: "Kick off" }];
    case "first_half":
      return [{ name: "half_time", label: "Half-time" }];
    case "half_time":
      return [{ name: "second_half", label: "Start second half" }];
    case "second_half":
    case "extra_second":
      return [{ name: "full_time", label: "Full-time" }];
    case "full_time": {
      if (!isKnockout || !level) return [];
      const options: { name: Period; label: string }[] = [];
      // Extra time only if the tournament configured it (extra_time_minutes > 0).
      if (!state.reachedExtraTime && settings.extraTimeMinutes > 0) {
        options.push({ name: "extra_first", label: `Start extra time (${settings.extraTimeMinutes}')` });
      }
      options.push({ name: "shootout", label: "Go to penalties" });
      return options;
    }
    case "extra_first":
      return [{ name: "extra_break", label: "Extra-time break" }];
    case "extra_break":
      return [{ name: "extra_second", label: "Start extra-time second half" }];
    default:
      return [];
  }
}

// Turns the match story into a result the normal result rules accept.
export function toResultInput(
  state: FootballState,
  isKnockout: boolean
): { ok: true; input: ResultInput } | { ok: false; message: string } {
  if (state.period !== "full_time" && state.period !== "shootout") {
    return { ok: false, message: "Record full-time before finishing the match." };
  }
  const input: ResultInput = {
    ...emptyResultInput,
    mode: "played",
    homeScore: String(state.home),
    awayScore: String(state.away),
    extraTime: state.reachedExtraTime,
  };
  if (isKnockout && state.home === state.away) {
    const s = state.shootout;
    if (state.period !== "shootout" || s.homeKicks + s.awayKicks === 0) {
      return { ok: false, message: "The score is level in a knockout. Go to penalties and record the kicks." };
    }
    if (s.home === s.away) {
      return { ok: false, message: "The shootout is level. Record more kicks until there is a winner." };
    }
    input.penHome = String(s.home);
    input.penAway = String(s.away);
  }
  return { ok: true, input };
}

// Parses the public live JSON into typed events.
export function parseEvents(raw: unknown): LiveEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: LiveEvent[] = [];
  for (const r of raw) {
    if (typeof r !== "object" || r === null) continue;
    const x = r as Record<string, unknown>;
    out.push({
      id: String(x.id ?? ""),
      seq: Number(x.seq ?? 0),
      type: String(x.type ?? ""),
      side: x.side === "home" || x.side === "away" ? x.side : null,
      minute: typeof x.minute === "number" ? x.minute : null,
      player: typeof x.player === "string" ? x.player : null,
      shirt: typeof x.shirt === "number" ? x.shirt : null,
      assist: typeof x.assist === "string" ? x.assist : null,
      other: typeof x.other === "string" ? x.other : null,
      payload:
        typeof x.payload === "object" && x.payload !== null
          ? (x.payload as Record<string, unknown>)
          : {},
      createdAt: String(x.createdAt ?? ""),
      voidedAt: typeof x.voidedAt === "string" ? x.voidedAt : null,
      voidReason: typeof x.voidReason === "string" ? x.voidReason : null,
    });
  }
  return out;
}
