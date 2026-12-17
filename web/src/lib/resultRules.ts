// Turns what an organizer typed into a clean, consistent result.
// Runs on the server (authoritative) and in the browser (quick feedback).
// The winner is DERIVED from the scores here, never typed in separately.

export type ResultInput = {
  mode: string; // "played" | "walkover"
  homeScore: string;
  awayScore: string;
  extraTime: boolean;
  penHome: string;
  penAway: string;
  cricketOutcome: string; // home_win | away_win | tie | no_result
  homeRuns: string;
  awayRuns: string;
  margin: string;
  games: { home: string; away: string }[];
  retired: boolean;
  retiredSide: string; // "home" | "away"
  walkoverWinner: string; // "home" | "away"
  notes: string;
};

export const emptyResultInput: ResultInput = {
  mode: "played",
  homeScore: "",
  awayScore: "",
  extraTime: false,
  penHome: "",
  penAway: "",
  cricketOutcome: "",
  homeRuns: "",
  awayRuns: "",
  margin: "",
  games: [
    { home: "", away: "" },
    { home: "", away: "" },
    { home: "", away: "" },
  ],
  retired: false,
  retiredSide: "",
  walkoverWinner: "",
  notes: "",
};

export type NormalizedResult = {
  outcome: "home_win" | "away_win" | "draw" | "tie" | "no_result";
  decidedBy: "normal" | "extra_time" | "penalties" | "walkover" | "retirement";
  homeScore: number | null;
  awayScore: number | null;
  details: Record<string, unknown>;
  notes: string | null;
};

export type ResultErrors = Record<string, string>;
export type NormalizeResult =
  | { ok: true; value: NormalizedResult }
  | { ok: false; errors: ResultErrors };

const INT = /^\d{1,4}$/;

function int(s: string): number | null {
  const v = s.trim();
  return INT.test(v) ? Number(v) : null;
}

// A badminton game is won at 21 with a 2-point lead, up to 30-29.
export function validBadmintonGame(a: number, b: number): boolean {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  if (hi === 21) return lo <= 19;
  if (hi > 21 && hi <= 29) return hi - lo === 2;
  if (hi === 30) return lo === 29;
  return false;
}

export function normalizeResult(
  sport: string,
  isKnockout: boolean,
  input: ResultInput
): NormalizeResult {
  const errors: ResultErrors = {};
  const notes = input.notes.trim();
  if (notes.length > 500) errors.notes = "Keep notes under 500 characters.";

  const done = (value: Omit<NormalizedResult, "notes">): NormalizeResult =>
    Object.keys(errors).length > 0
      ? { ok: false, errors }
      : { ok: true, value: { ...value, notes: notes === "" ? null : notes } };

  const fail = (): NormalizeResult => ({ ok: false, errors });

  // Walkover: one side wins without playing.
  if (input.mode === "walkover") {
    if (input.walkoverWinner !== "home" && input.walkoverWinner !== "away") {
      errors.walkoverWinner = "Choose which side wins the walkover.";
      return fail();
    }
    return done({
      outcome: input.walkoverWinner === "home" ? "home_win" : "away_win",
      decidedBy: "walkover",
      homeScore: null,
      awayScore: null,
      details: {},
    });
  }
  if (input.mode !== "played") {
    errors.mode = "Choose whether the match was played or a walkover.";
    return fail();
  }

  if (sport === "football") {
    const h = int(input.homeScore);
    const a = int(input.awayScore);
    if (h === null) errors.homeScore = "Enter the home goals (0 to 9999).";
    if (a === null) errors.awayScore = "Enter the away goals (0 to 9999).";
    if (h === null || a === null) return fail();

    if (h !== a) {
      return done({
        outcome: h > a ? "home_win" : "away_win",
        decidedBy: input.extraTime ? "extra_time" : "normal",
        homeScore: h,
        awayScore: a,
        details: {},
      });
    }
    if (!isKnockout) {
      return done({
        outcome: "draw",
        decidedBy: "normal",
        homeScore: h,
        awayScore: a,
        details: {},
      });
    }
    // Level in a knockout: penalties decide it.
    const ph = int(input.penHome);
    const pa = int(input.penAway);
    if (ph === null || pa === null) {
      errors.penHome = "A knockout match cannot end level. Enter the penalty shootout score.";
      return fail();
    }
    if (ph === pa) {
      errors.penHome = "A penalty shootout needs a winner.";
      return fail();
    }
    return done({
      outcome: ph > pa ? "home_win" : "away_win",
      decidedBy: "penalties",
      homeScore: h,
      awayScore: a,
      details: { penalties: [ph, pa], extraTime: input.extraTime },
    });
  }

  if (sport === "cricket") {
    const allowed = ["home_win", "away_win", "tie", "no_result"];
    if (!allowed.includes(input.cricketOutcome)) {
      errors.cricketOutcome = "Choose the result.";
      return fail();
    }
    if (isKnockout && (input.cricketOutcome === "tie" || input.cricketOutcome === "no_result")) {
      errors.cricketOutcome =
        "A knockout match needs a winner. Record the super over or the deciding rule as a win.";
      return fail();
    }
    const details: Record<string, unknown> = {};
    const hr = input.homeRuns.trim();
    const ar = input.awayRuns.trim();
    if (hr !== "") {
      const v = int(hr);
      if (v === null) errors.homeRuns = "Enter runs as a whole number.";
      else details.homeRuns = v;
    }
    if (ar !== "") {
      const v = int(ar);
      if (v === null) errors.awayRuns = "Enter runs as a whole number.";
      else details.awayRuns = v;
    }
    const margin = input.margin.trim();
    if (margin.length > 100) errors.margin = "Keep the margin under 100 characters.";
    else if (margin) details.margin = margin;
    return done({
      outcome: input.cricketOutcome as NormalizedResult["outcome"],
      decidedBy: "normal",
      homeScore: null,
      awayScore: null,
      details,
    });
  }

  if (sport === "badminton") {
    const filled = input.games.filter((g) => g.home.trim() !== "" || g.away.trim() !== "");
    if (filled.length === 0) {
      errors.games = "Enter the game scores.";
      return fail();
    }
    // Games must be entered in order with no gaps.
    for (let i = 0; i < input.games.length; i++) {
      const g = input.games[i];
      const empty = g.home.trim() === "" && g.away.trim() === "";
      if (empty && input.games.slice(i + 1).some((x) => x.home.trim() !== "" || x.away.trim() !== "")) {
        errors.games = "Enter games in order, without leaving a gap.";
        return fail();
      }
    }
    const parsed: [number, number][] = [];
    for (let i = 0; i < filled.length; i++) {
      const h = int(filled[i].home);
      const a = int(filled[i].away);
      if (h === null || a === null) {
        errors.games = `Game ${i + 1}: enter both scores as whole numbers.`;
        return fail();
      }
      parsed.push([h, a]);
    }

    if (input.retired) {
      if (input.retiredSide !== "home" && input.retiredSide !== "away") {
        errors.retiredSide = "Choose which side retired.";
        return fail();
      }
      // Finished games must be valid. Only the last game may be unfinished,
      // and an unfinished game does not count as a game won.
      let hw = 0;
      let aw = 0;
      for (let i = 0; i < parsed.length; i++) {
        const [h, a] = parsed[i];
        const finished = validBadmintonGame(h, a);
        if (!finished && i < parsed.length - 1) {
          errors.games = `Game ${i + 1} is not a valid finished game score.`;
          return fail();
        }
        if (finished) {
          if (h > a) hw++;
          else aw++;
        }
      }
      if (hw === 2 || aw === 2) {
        errors.games = "The match was already decided before the retirement.";
        return fail();
      }
      return done({
        outcome: input.retiredSide === "home" ? "away_win" : "home_win",
        decidedBy: "retirement",
        homeScore: hw,
        awayScore: aw,
        details: { games: parsed, retiredSide: input.retiredSide },
      });
    }

    for (let i = 0; i < parsed.length; i++) {
      if (!validBadmintonGame(parsed[i][0], parsed[i][1])) {
        errors.games = `Game ${i + 1} (${parsed[i][0]}-${parsed[i][1]}) is not a valid score. A game is won at 21 with a 2-point lead, up to 30-29.`;
        return fail();
      }
    }
    let hw = 0;
    let aw = 0;
    for (let i = 0; i < parsed.length; i++) {
      if (hw === 2 || aw === 2) {
        errors.games = "The match was already decided. Remove the extra game.";
        return fail();
      }
      if (parsed[i][0] > parsed[i][1]) hw++;
      else aw++;
    }
    if (hw !== 2 && aw !== 2) {
      errors.games = "A best-of-three match needs a side to win two games (or record a retirement).";
      return fail();
    }
    return done({
      outcome: hw > aw ? "home_win" : "away_win",
      decidedBy: "normal",
      homeScore: hw,
      awayScore: aw,
      details: { games: parsed },
    });
  }

  errors.mode = "Results for this sport are not supported yet.";
  return fail();
}

export type ResultFormState = {
  ok: boolean;
  message: string;
  errors: ResultErrors;
};

export const idleResultState: ResultFormState = { ok: false, message: "", errors: {} };

// Saved result row -> the edit form's input state, so the organiser sees the
// current scores when correcting a result (P0: edit a previously saved result).
export function resultToInput(
  sport: string,
  r: {
    outcome: string;
    decided_by: string;
    home_score: number | null;
    away_score: number | null;
    details: Record<string, unknown> | null;
    notes: string | null;
  }
): ResultInput {
  const d = r.details ?? {};
  const pens = Array.isArray(d.penalties) ? (d.penalties as unknown[]) : [];
  const gamesRaw = Array.isArray(d.games) ? (d.games as unknown[]) : [];
  const num = (v: unknown): string => (v === null || v === undefined ? "" : String(v));
  return {
    mode: r.decided_by === "walkover" ? "walkover" : "played",
    homeScore: num(r.home_score),
    awayScore: num(r.away_score),
    extraTime: d.extraTime === true,
    penHome: num(pens[0]),
    penAway: num(pens[1]),
    cricketOutcome: sport === "cricket" ? r.outcome : "",
    homeRuns: num(d.homeRuns),
    awayRuns: num(d.awayRuns),
    margin: num(d.margin),
    games: [0, 1, 2].map((i) => {
      const g = gamesRaw[i] as { home?: unknown; away?: unknown } | undefined;
      return { home: num(g?.home), away: num(g?.away) };
    }),
    retired: typeof d.retiredSide === "string" && d.retiredSide !== "",
    retiredSide: typeof d.retiredSide === "string" ? d.retiredSide : "",
    walkoverWinner:
      r.decided_by === "walkover" ? (r.outcome === "home_win" ? "home" : "away") : "",
    notes: r.notes ?? "",
  };
}
