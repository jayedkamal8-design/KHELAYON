import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeResult,
  validBadmintonGame,
  emptyResultInput,
  type ResultInput,
} from "../src/lib/resultRules.ts";

const input = (over: Partial<ResultInput>): ResultInput => ({ ...emptyResultInput, ...over });

test("football: winner derived from the score, never typed in", () => {
  const r = normalizeResult("football", false, input({ homeScore: "2", awayScore: "1" }));
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.value.outcome, "home_win");
  assert.equal(r.value.decidedBy, "normal");
  assert.equal(r.value.homeScore, 2);
});

test("football league draw is a draw; garbage scores are rejected", () => {
  const d = normalizeResult("football", false, input({ homeScore: "0", awayScore: "0" }));
  assert.ok(d.ok && d.value.outcome === "draw");
  assert.equal(normalizeResult("football", false, input({ homeScore: "x", awayScore: "1" })).ok, false);
  assert.equal(normalizeResult("football", false, input({ homeScore: "-1", awayScore: "1" })).ok, false);
});

test("football knockout cannot end level without penalties", () => {
  const r = normalizeResult("football", true, input({ homeScore: "1", awayScore: "1" }));
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.match(r.errors.penHome ?? "", /penalty/i);

  const p = normalizeResult(
    "football",
    true,
    input({ homeScore: "1", awayScore: "1", penHome: "4", penAway: "2" })
  );
  assert.ok(p.ok);
  if (!p.ok) return;
  assert.equal(p.value.outcome, "home_win");
  assert.equal(p.value.decidedBy, "penalties");
  assert.deepEqual(p.value.details.penalties, [4, 2]);
});

test("football: level penalties are invalid; extra time is recorded", () => {
  assert.equal(
    normalizeResult("football", true, input({ homeScore: "2", awayScore: "2", penHome: "5", penAway: "5" })).ok,
    false
  );
  const et = normalizeResult("football", true, input({ homeScore: "3", awayScore: "2", extraTime: true }));
  assert.ok(et.ok && et.value.decidedBy === "extra_time");
});

test("walkover: needs a chosen winner and carries no scores", () => {
  assert.equal(normalizeResult("football", false, input({ mode: "walkover" })).ok, false);
  const w = normalizeResult("football", false, input({ mode: "walkover", walkoverWinner: "away" }));
  assert.ok(w.ok);
  if (!w.ok) return;
  assert.equal(w.value.outcome, "away_win");
  assert.equal(w.value.decidedBy, "walkover");
  assert.equal(w.value.homeScore, null);
});

test("cricket: outcomes are explicit; knockouts need a winner", () => {
  assert.equal(normalizeResult("cricket", false, input({})).ok, false);
  const tie = normalizeResult("cricket", false, input({ cricketOutcome: "tie" }));
  assert.ok(tie.ok && tie.value.outcome === "tie");
  assert.equal(
    normalizeResult("cricket", true, input({ cricketOutcome: "tie" })).ok,
    false,
    "a knockout can never be recorded as a tie"
  );
  const win = normalizeResult(
    "cricket",
    false,
    input({ cricketOutcome: "home_win", homeRuns: "182", margin: "by 5 wickets" })
  );
  assert.ok(win.ok);
  if (!win.ok) return;
  assert.deepEqual(win.value.details, { homeRuns: 182, margin: "by 5 wickets" });
});

test("badminton game scores: 21 needs a 2-point lead, 30-29 ends it", () => {
  assert.equal(validBadmintonGame(21, 19), true);
  assert.equal(validBadmintonGame(21, 20), false);
  assert.equal(validBadmintonGame(22, 20), true);
  assert.equal(validBadmintonGame(22, 21), false);
  assert.equal(validBadmintonGame(25, 23), true);
  assert.equal(validBadmintonGame(30, 29), true);
  assert.equal(validBadmintonGame(31, 30), false);
  assert.equal(validBadmintonGame(15, 10), false);
});

test("badminton match: best of three, games in order, no dead rubbers", () => {
  const win = normalizeResult(
    "badminton",
    false,
    input({ games: [{ home: "21", away: "15" }, { home: "18", away: "21" }, { home: "21", away: "12" }] })
  );
  assert.ok(win.ok);
  if (!win.ok) return;
  assert.equal(win.value.outcome, "home_win");
  assert.equal(win.value.homeScore, 2);
  assert.equal(win.value.awayScore, 1);

  // A third game after 2-0 is dead — rejected.
  assert.equal(
    normalizeResult(
      "badminton",
      false,
      input({ games: [{ home: "21", away: "15" }, { home: "21", away: "18" }, { home: "21", away: "12" }] })
    ).ok,
    false
  );
  // Gaps are not allowed: empty game 2 but game 3 filled.
  assert.equal(
    normalizeResult(
      "badminton",
      false,
      input({ games: [{ home: "21", away: "15" }, { home: "", away: "" }, { home: "21", away: "12" }] })
    ).ok,
    false
  );
  // 1-1 without a deciding game is incomplete.
  assert.equal(
    normalizeResult(
      "badminton",
      false,
      input({ games: [{ home: "21", away: "15" }, { home: "18", away: "21" }] })
    ).ok,
    false
  );
});

test("badminton retirement: unfinished last game, match awarded to the other side", () => {
  const r = normalizeResult(
    "badminton",
    false,
    input({
      games: [{ home: "21", away: "19" }, { home: "8", away: "3" }],
      retired: true,
      retiredSide: "home",
    })
  );
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.value.outcome, "away_win", "the retiring side loses");
  assert.equal(r.value.decidedBy, "retirement");
  assert.equal(r.value.homeScore, 1, "the unfinished game is not counted");

  // Retiring after the match is already decided is refused.
  assert.equal(
    normalizeResult(
      "badminton",
      false,
      input({
        games: [{ home: "21", away: "19" }, { home: "21", away: "18" }, { home: "3", away: "1" }],
        retired: true,
        retiredSide: "away",
      })
    ).ok,
    false
  );
});

test("unsupported sports refuse instead of pretending", () => {
  const r = normalizeResult("tennis", false, input({ homeScore: "1", awayScore: "0" }));
  assert.equal(r.ok, false);
});
