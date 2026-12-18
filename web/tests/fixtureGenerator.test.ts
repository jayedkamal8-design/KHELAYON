import test from "node:test";
import assert from "node:assert/strict";
import {
  roundRobin,
  singleElimination,
  bracketSlots,
  generateFixtures,
  type GeneratedMatch,
} from "../src/lib/fixtureGenerator.ts";

// ---- invariants -----------------------------------------------------------

function pairsOnce(matches: GeneratedMatch[]): Map<string, number> {
  const seen = new Map<string, number>();
  for (const m of matches) {
    assert.ok(m.homeEntryId && m.awayEntryId, "league match needs two entries");
    assert.notEqual(m.homeEntryId, m.awayEntryId, "no team plays itself");
    const key = [m.homeEntryId, m.awayEntryId].sort().join("|");
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  return seen;
}

function allSourcesResolve(matches: GeneratedMatch[]): void {
  const bySlot = new Map<string, GeneratedMatch>();
  for (const m of matches) bySlot.set(`${m.round}:${m.matchNo}`, m);
  for (const m of matches) {
    for (const src of [m.homeSource, m.awaySource]) {
      if (!src) continue;
      const feeder = bySlot.get(`${src.round}:${src.matchNo}`);
      assert.ok(feeder, `source ${src.round}:${src.matchNo} must exist`);
      assert.ok(src.round < m.round, "sources come from an earlier round");
    }
  }
}

// ---- round robin ----------------------------------------------------------

test("round robin 4: every pair meets exactly once, 6 matches", () => {
  const ms = roundRobin(["a", "b", "c", "d"], false);
  assert.equal(ms.length, 6);
  const seen = pairsOnce(ms);
  assert.equal(seen.size, 6);
  for (const count of seen.values()) assert.equal(count, 1);
  for (const m of ms) assert.equal(m.round >= 1 && m.round <= 3, true);
});

test("round robin 5: 10 matches, no byes, every pair once", () => {
  const ms = roundRobin(["a", "b", "c", "d", "e"], false);
  assert.equal(ms.length, 10);
  const seen = pairsOnce(ms);
  assert.equal(seen.size, 10);
});

test("double round robin 4: every pair meets exactly twice", () => {
  const ms = roundRobin(["a", "b", "c", "d"], true);
  assert.equal(ms.length, 12);
  const seen = pairsOnce(ms);
  assert.equal(seen.size, 6);
  for (const count of seen.values()) assert.equal(count, 2);
});

// ---- single elimination ---------------------------------------------------

test("single elimination 5: n-1 matches, byes advance, every slot has a source or an entry", () => {
  const ms = singleElimination(["a", "b", "c", "d", "e"]);
  assert.equal(ms.length, 4, "a knockout of 5 has 4 matches");
  const assigned = ms.flatMap((m) => [m.homeEntryId, m.awayEntryId]).filter(Boolean);
  assert.equal(assigned.length, 5, "every entry is placed exactly once");
  assert.equal(new Set(assigned).size, 5, "no entry placed twice");
  allSourcesResolve(ms);
  // Byes: exactly one first-round play-in for 5 entries (3 byes).
  const round1 = ms.filter((m) => m.round === 1);
  assert.equal(round1.length, 1);
  // Final is round 3 and takes both semi-final winners.
  const final = ms.find((m) => m.round === 3);
  assert.ok(final);
  assert.ok(final!.homeSource && final!.awaySource);
});

test("bracketSlots sizes to the next power of two", () => {
  assert.equal(bracketSlots(4).length, 4);
  assert.equal(bracketSlots(5).length, 8);
  assert.equal(bracketSlots(8).length, 8);
  assert.equal(bracketSlots(9).length, 16);
});

// ---- group stage ----------------------------------------------------------

test("groups (8 entries, 2 groups of 4): full group round robins + qualifier knockout", () => {
  const ms = generateFixtures("groups", ["a", "b", "c", "d", "e", "f", "g", "h"], {
    seedMode: "entered",
    seed: 1,
    doubleRoundRobin: false,
    groupCount: 2,
    qualifyPerGroup: 2,
  });
  assert.ok(ms.length > 0);
  const groupMatches = ms.filter((m) => m.groupLabel);
  const knockout = ms.filter((m) => !m.groupLabel);
  // Each group of 4 plays C(4,2)=6; two groups.
  assert.equal(groupMatches.length, 12);
  // Group matches only involve entries from their own group.
  const groupOf = new Map<string, string>();
  for (const m of groupMatches) {
    for (const id of [m.homeEntryId, m.awayEntryId]) {
      if (id) groupOf.set(id, m.groupLabel!);
    }
  }
  for (const m of groupMatches) {
    assert.equal(groupOf.get(m.homeEntryId!), m.groupLabel);
    assert.equal(groupOf.get(m.awayEntryId!), m.groupLabel);
  }
  // Knockout: semis carry qualifier codes (A1/B2, B1/A2) and no entries yet.
  const semis = knockout.filter((m) => m.round === Math.min(...knockout.map((k) => k.round)));
  assert.equal(semis.length, 2);
  const codes = semis.flatMap((m) => [m.homeQualifier, m.awayQualifier]).sort();
  assert.deepEqual(codes, ["A1", "A2", "B1", "B2"]);
  for (const m of semis) {
    assert.equal(m.homeEntryId, null);
    assert.equal(m.awayEntryId, null);
  }
  // The final's sources are the semis.
  const final = knockout.find((m) => m.round === Math.max(...knockout.map((k) => k.round)));
  assert.ok(final?.homeSource && final?.awaySource);
  allSourcesResolve(ms);
});

test("groups with an impossible setup generates nothing", () => {
  assert.deepEqual(
    generateFixtures("groups", ["a", "b", "c"], {
      seedMode: "entered",
      seed: 1,
      doubleRoundRobin: false,
      groupCount: 2,
      qualifyPerGroup: 2,
    }),
    []
  );
  assert.deepEqual(
    generateFixtures("groups", ["a", "b", "c", "d"], {
      seedMode: "entered",
      seed: 1,
      doubleRoundRobin: false,
      groupCount: 2,
      qualifyPerGroup: 3,
    }),
    [],
    "only 1 or 2 qualifiers per group are supported"
  );
});

test("unknown format generates nothing", () => {
  assert.deepEqual(
    generateFixtures("swiss", ["a", "b"], { seedMode: "entered", seed: 1, doubleRoundRobin: false }),
    []
  );
});
