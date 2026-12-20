import test from "node:test";
import assert from "node:assert/strict";
import {
  AWARD_KEYS,
  AWARD_LABELS,
  LEADERBOARDS,
  STATISTICS_BACKED_AWARDS,
  isAwardKey,
  leaderboardRows,
  rankWithTies,
  type PlayerStatsRow,
} from "../src/lib/playerStats.ts";

function row(name: string, over: Partial<PlayerStatsRow> = {}): PlayerStatsRow {
  return {
    player_id: name,
    player_name: name,
    team_name: "Team",
    team_logo_url: null,
    goals: 0,
    penalties_scored: 0,
    own_goals: 0,
    assists: 0,
    yellow_cards: 0,
    red_cards: 0,
    appearances: 0,
    starts: 0,
    minutes: 0,
    clean_sheets: 0,
    shootout_scored: 0,
    shootout_missed: 0,
    ...over,
  };
}

test("tied statistics share the same rank and the next rank skips", () => {
  const rows = [
    row("A", { goals: 5 }),
    row("B", { goals: 3 }),
    row("C", { goals: 3 }),
    row("D", { goals: 1 }),
  ];
  const ranked = rankWithTies(rows, "goals");
  assert.deepEqual(
    ranked.map((r) => [r.player.player_name, r.value, r.rank]),
    [
      ["A", 5, 1],
      ["B", 3, 2],
      ["C", 3, 2],
      ["D", 1, 4],
    ]
  );
});

test("ties fall back to player name order for display only, ranks unchanged", () => {
  const rows = [row("Zoe", { goals: 2 }), row("Adam", { goals: 2 })];
  const ranked = rankWithTies(rows, "goals");
  assert.deepEqual(
    ranked.map((r) => r.player.player_name),
    ["Adam", "Zoe"]
  );
  assert.ok(ranked.every((r) => r.rank === 1));
});

test("a full tie keeps everyone at rank 1", () => {
  const rows = [row("A", { assists: 1 }), row("B", { assists: 1 }), row("C", { assists: 1 })];
  assert.ok(rankWithTies(rows, "assists").every((r) => r.rank === 1));
});

test("nonzero leaderboards drop zero rows when there is data", () => {
  const rows = [
    row("A", { clean_sheets: 2 }),
    row("B", { clean_sheets: 0 }),
    row("C", { clean_sheets: 1 }),
  ];
  const col = LEADERBOARDS.find((c) => c.key === "clean_sheets")!;
  const out = leaderboardRows(rows, col);
  assert.deepEqual(
    out.map((r) => r.player.player_name),
    ["A", "C"]
  );
});

test("an all-zero leaderboard still shows something rather than going blank", () => {
  const rows = [row("A"), row("B")];
  const col = LEADERBOARDS.find((c) => c.key === "goals")!;
  assert.equal(leaderboardRows(rows, col).length, 2);
});

test("every award key has a label and statistics-backed keys are real keys", () => {
  for (const key of AWARD_KEYS) {
    assert.ok(AWARD_LABELS[key], `missing label for ${key}`);
    assert.ok(isAwardKey(key));
  }
  for (const key of STATISTICS_BACKED_AWARDS) {
    assert.ok(isAwardKey(key));
  }
  assert.ok(!isAwardKey("nobodys_award"));
  // Organizer-only awards must not pretend statistics back them.
  assert.ok(!STATISTICS_BACKED_AWARDS.includes("player_of_the_tournament"));
  assert.ok(!STATISTICS_BACKED_AWARDS.includes("best_defender"));
  assert.ok(!STATISTICS_BACKED_AWARDS.includes("mvp"));
});

test("leaderboards cover the requested rankings", () => {
  const keys = LEADERBOARDS.map((c) => c.key);
  for (const required of [
    "goals",
    "assists",
    "appearances",
    "minutes",
    "clean_sheets",
    "yellow_cards",
    "red_cards",
  ] as const) {
    assert.ok(keys.includes(required), `missing leaderboard for ${required}`);
  }
});
