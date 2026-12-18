import test from "node:test";
import assert from "node:assert/strict";
import { computeStandings, type Competitor, type StandingResult } from "../src/lib/standings.ts";

const teams: Competitor[] = [
  { key: "a", name: "Alpha" },
  { key: "b", name: "Bravo" },
  { key: "c", name: "Charlie" },
];

const res = (
  homeKey: string,
  awayKey: string,
  outcome: string,
  homeScore: number | null = null,
  awayScore: number | null = null,
  details: Record<string, unknown> | null = null
): StandingResult => ({
  homeKey,
  awayKey,
  outcome,
  homeScore,
  awayScore,
  decidedBy: "normal",
  details,
});

test("football: 3/1/0 points and correct rank order", () => {
  const rows = computeStandings("football", teams, [
    res("a", "b", "home_win", 2, 0),
    res("a", "c", "draw", 1, 1),
    res("b", "c", "home_win", 3, 1),
  ]);
  const byKey = Object.fromEntries(rows.map((r) => [r.key, r]));
  assert.equal(byKey.a.points, 4); // win + draw
  assert.equal(byKey.b.points, 3);
  assert.equal(byKey.c.points, 1); // draw + loss -> 1
  assert.deepEqual(rows.map((r) => r.key), ["a", "b", "c"]);
  assert.deepEqual(rows.map((r) => r.rank), [1, 2, 3]);
});

test("football tie-breakers: goal difference, then goals scored", () => {
  // a and b both win once: same points. a 3-0 (diff +3), b 1-0 (diff +1).
  let rows = computeStandings("football", teams, [
    res("a", "c", "home_win", 3, 0),
    res("b", "c", "home_win", 1, 0),
    res("a", "b", "draw", 0, 0),
  ]);
  // a: 4 pts, +3; b: 4 pts, +1
  assert.equal(rows[0].key, "a");
  assert.equal(rows[1].key, "b");

  // Equal goal difference, goals scored breaks it: a wins 3-2, b wins 1-0.
  rows = computeStandings("football", teams, [
    res("a", "c", "home_win", 3, 2),
    res("b", "c", "home_win", 1, 0),
    res("a", "b", "draw", 0, 0),
  ]);
  // a: 4 pts, +1, 3 scored; b: 4 pts, +1, 1 scored
  assert.equal(rows[0].key, "a");

  // Completely level (same points, diff, scored): alphabetical by name.
  rows = computeStandings("football", teams, [
    res("a", "b", "draw", 0, 0),
    res("a", "c", "draw", 0, 0),
    res("b", "c", "draw", 0, 0),
  ]);
  assert.deepEqual(rows.map((r) => r.name), ["Alpha", "Bravo", "Charlie"]);
});

test("walkover: winner gets the points, no scores enter the table", () => {
  const rows = computeStandings("football", teams, [
    res("a", "b", "home_win", null, null), // walkover for a
    res("b", "c", "draw", 2, 2),
  ]);
  const byKey = Object.fromEntries(rows.map((r) => [r.key, r]));
  assert.equal(byKey.a.won, 1);
  assert.equal(byKey.a.points, 3);
  assert.equal(byKey.a.played, 1);
  assert.equal(byKey.a.scoreFor, 0, "a walkover contributes no goals");
  assert.equal(byKey.b.lost, 1);
});

test("no-result matches give no football points but count as played", () => {
  const rows = computeStandings("football", teams, [res("a", "b", "no_result")]);
  const byKey = Object.fromEntries(rows.map((r) => [r.key, r]));
  assert.equal(byKey.a.noResult, 1);
  assert.equal(byKey.a.points, 0);
  assert.equal(byKey.a.played, 1);
});

test("cricket: win 2, tie 1 each, no-result 1 each", () => {
  const rows = computeStandings("cricket", teams, [
    res("a", "b", "home_win"),
    res("a", "c", "tie"),
    res("b", "c", "no_result"),
  ]);
  const byKey = Object.fromEntries(rows.map((r) => [r.key, r]));
  assert.equal(byKey.a.points, 3); // win 2 + tie 1
  assert.equal(byKey.b.points, 1); // loss 0 + no-result 1
  assert.equal(byKey.c.points, 2); // tie 1 + no-result 1
});

test("badminton: game points accumulate and wins are worth 1", () => {
  const rows = computeStandings("badminton", teams, [
    res("a", "b", "home_win", 2, 1, { games: [[21, 15], [18, 21], [21, 12]] }),
    res("b", "c", "home_win", 2, 0, { games: [[21, 19], [21, 18]] }),
  ]);
  const byKey = Object.fromEntries(rows.map((r) => [r.key, r]));
  assert.equal(byKey.a.won, 1);
  assert.equal(byKey.a.points, 1);
  assert.equal(byKey.a.pointsFor, 21 + 18 + 21);
  assert.equal(byKey.a.pointsAgainst, 15 + 21 + 12);
  assert.equal(byKey.a.pointDiff, (21 + 18 + 21) - (15 + 21 + 12));
  // Badminton ranks on points then wins then goal (game) diff.
  assert.equal(rows[0].key, "a");
});

test("results with unknown competitors are ignored, not crashes", () => {
  const rows = computeStandings("football", teams, [
    res("ghost", "a", "home_win", 5, 0),
    res("a", "b", "home_win", 1, 0),
  ]);
  assert.equal(rows.length, 3);
  const byKey = Object.fromEntries(rows.map((r) => [r.key, r]));
  assert.equal(byKey.a.points, 3);
});
