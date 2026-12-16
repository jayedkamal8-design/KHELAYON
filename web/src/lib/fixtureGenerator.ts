// Pure fixture-generation logic. No database, no randomness of its own:
// the same entries + the same options + the same seed always give the same
// fixtures, so a preview and the saved result are identical.

export type SourceRef = { round: number; matchNo: number };

export type GeneratedMatch = {
  round: number;
  matchNo: number;
  roundLabel: string;
  homeEntryId: string | null;
  awayEntryId: string | null;
  homeSource: SourceRef | null;
  awaySource: SourceRef | null;
  // Group stage: which group this match belongs to, and — for knockout slots
  // fed by a group position — the qualifier code ('A1' = winner of Group A).
  groupLabel?: string | null;
  homeQualifier?: string | null;
  awayQualifier?: string | null;
};

export type SeedMode = "random" | "entered";

export type GenerateOptions = {
  seedMode: SeedMode;
  seed: number;
  doubleRoundRobin: boolean;
  // Group stage only.
  groupCount?: number;
  qualifyPerGroup?: number;
  // Organizer's own group assignment { entryId: "A" } — overrides the draw.
  customGroups?: Record<string, string>;
};

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Small, stable fingerprint of a list of ids (not for security).
export function fingerprint(ids: string[]): string {
  let h = 0x811c9dc5;
  const s = ids.join(",");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export function defaultSeed(key: string): number {
  return (parseInt(fingerprint([key]), 16) % 2147483646) + 1;
}

// "entered" keeps registration order (first entry = top seed).
export function orderEntries(
  ids: string[],
  seedMode: SeedMode,
  seed: number
): string[] {
  return seedMode === "entered" ? [...ids] : shuffle(ids, mulberry32(seed));
}

export function roundRobin(order: string[], double: boolean): GeneratedMatch[] {
  if (order.length < 2) return [];
  const slots: (string | null)[] = [...order];
  if (slots.length % 2 === 1) slots.push(null); // a "bye" slot for odd counts
  const n = slots.length;
  const rounds = n - 1;
  const out: GeneratedMatch[] = [];
  let arr = [...slots];

  for (let r = 0; r < rounds; r++) {
    let matchNo = 1;
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a === null || b === null) continue;
      const flip = i === 0 ? r % 2 === 1 : i % 2 === 1;
      const home = flip ? b : a;
      const away = flip ? a : b;
      out.push({
        round: r + 1,
        matchNo: matchNo++,
        roundLabel: `Round ${r + 1}`,
        homeEntryId: home,
        awayEntryId: away,
        homeSource: null,
        awaySource: null,
      });
    }
    // keep the first slot fixed, rotate the rest
    arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
  }

  if (double) {
    const firstLeg = [...out];
    for (const m of firstLeg) {
      out.push({
        ...m,
        round: m.round + rounds,
        roundLabel: `Round ${m.round + rounds}`,
        homeEntryId: m.awayEntryId,
        awayEntryId: m.homeEntryId,
      });
    }
  }
  return out;
}

export function bracketSlots(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const total = order.length * 2 + 1;
    const next: number[] = [];
    for (const s of order) next.push(s, total - s);
    order = next;
  }
  return order;
}

function eliminationLabel(round: number, rounds: number): string {
  if (round === rounds) return "Final";
  if (round === rounds - 1) return "Semi-final";
  if (round === rounds - 2) return "Quarter-final";
  return `Round ${round}`;
}

type Node = {
  entry: string | null; // set for a bye (entry advances without playing)
  stored: boolean;
};

export function singleElimination(order: string[]): GeneratedMatch[] {
  const n = order.length;
  if (n < 2) return [];
  let size = 1;
  while (size < n) size *= 2;
  const rounds = Math.log2(size);
  const slots = bracketSlots(size);
  const out: GeneratedMatch[] = [];

  // Round 1
  let prev: Node[] = [];
  for (let m = 0; m < size / 2; m++) {
    const seedA = slots[2 * m];
    const seedB = slots[2 * m + 1];
    const a = seedA <= n ? order[seedA - 1] : null;
    const b = seedB <= n ? order[seedB - 1] : null;
    if (a !== null && b !== null) {
      out.push({
        round: 1,
        matchNo: m + 1,
        roundLabel: eliminationLabel(1, rounds),
        homeEntryId: a,
        awayEntryId: b,
        homeSource: null,
        awaySource: null,
      });
      prev.push({ entry: null, stored: true });
    } else {
      prev.push({ entry: a ?? b, stored: false }); // bye
    }
  }

  // Later rounds
  for (let r = 2; r <= rounds; r++) {
    const count = size / 2 ** r;
    const current: Node[] = [];
    for (let m = 0; m < count; m++) {
      const left = prev[2 * m];
      const right = prev[2 * m + 1];
      const side = (node: Node, matchNo: number) =>
        node.stored
          ? { entry: null, source: { round: r - 1, matchNo } }
          : { entry: node.entry, source: null };
      const home = side(left, 2 * m + 1);
      const away = side(right, 2 * m + 2);
      out.push({
        round: r,
        matchNo: m + 1,
        roundLabel: eliminationLabel(r, rounds),
        homeEntryId: home.entry,
        awayEntryId: away.entry,
        homeSource: home.source,
        awaySource: away.source,
      });
      current.push({ entry: null, stored: true });
    }
    prev = current;
  }
  return out;
}

export function generateFixtures(
  format: string,
  entryIds: string[],
  options: GenerateOptions
): GeneratedMatch[] {
  const order = orderEntries(entryIds, options.seedMode, options.seed);
  if (format === "round_robin") return roundRobin(order, options.doubleRoundRobin);
  if (format === "single_elimination") return singleElimination(order);
  if (format === "groups") {
    const q = options.qualifyPerGroup ?? 0;
    if (q !== 1 && q !== 2) return [];
    if (options.customGroups) {
      return groupStage(order, 0, q, options.doubleRoundRobin, options.customGroups);
    }
    const gc = options.groupCount ?? 0;
    if (gc < 2 || gc > 8 || entryIds.length < gc * 2) {
      return [];
    }
    return groupStage(order, gc, q, options.doubleRoundRobin);
  }
  return [];
}

function groupLetter(i: number): string {
  return String.fromCharCode(65 + i); // 0 -> A ... 7 -> H
}

// Group stage: entries are dealt into balanced groups (in the draw order),
// each group plays a round robin, then the top qualify_per_group teams from
// each group feed a knockout bracket. Knockout slots carry qualifier codes
// ('A1', 'B2', ...) instead of entry ids until the groups are finished.
export function groupStage(
  order: string[],
  groupCount: number,
  qualify: number,
  double: boolean,
  customGroups?: Record<string, string>
): GeneratedMatch[] {
  const groups: string[][] = [];
  let customLetters: string[] | null = null;
  if (customGroups) {
    // Organizer's own assignment: letters A.. in order, entries in draw order.
    customLetters = [...new Set(Object.values(customGroups))].sort();
    if (customLetters.length < 2) return [];
    for (const letter of customLetters) {
      const members = order.filter((id) => customGroups![id] === letter);
      if (members.length < 2) return [];
      groups.push(members);
    }
  } else {
    const n = order.length;
    const base = Math.floor(n / groupCount);
    const rem = n % groupCount;
    let idx = 0;
    for (let g = 0; g < groupCount; g++) {
      const size = base + (g < rem ? 1 : 0);
      groups.push(order.slice(idx, idx + size));
      idx += size;
    }
  }

  const letterOf = (i: number): string =>
    customLetters && customLetters[i] ? customLetters[i] : groupLetter(i);

  // Group matches, numbered as shared matchdays across all groups.
  const perGroup = groups.map((g) => roundRobin(g, double));
  const maxMd = perGroup.reduce(
    (max, mm) => Math.max(max, ...mm.map((m) => m.round)),
    0
  );
  const out: GeneratedMatch[] = [];
  const nextNo = new Map<number, number>();
  for (let md = 1; md <= maxMd; md++) {
    for (let g = 0; g < groups.length; g++) {
      for (const m of perGroup[g]) {
        if (m.round !== md) continue;
        const no = (nextNo.get(md) ?? 0) + 1;
        nextNo.set(md, no);
        out.push({
          ...m,
          round: md,
          matchNo: no,
          roundLabel: `Matchday ${md}`,
          groupLabel: letterOf(g),
          homeQualifier: null,
          awayQualifier: null,
        });
      }
    }
  }

  // Knockout: winners first (A1, B1, ...), then runners-up (A2, B2, ...).
  // singleElimination already handles byes for non-power-of-two fields; its
  // "entry" strings are our qualifier codes, so move them into the qualifier
  // fields and shift the rounds after the matchdays.
  const codes: string[] = [];
  for (let pos = 1; pos <= qualify; pos++) {
    for (let g = 0; g < groups.length; g++) codes.push(`${letterOf(g)}${pos}`);
  }
  const ko = singleElimination(codes).map((m) => ({
    ...m,
    round: m.round + maxMd,
    homeEntryId: null,
    awayEntryId: null,
    homeQualifier: m.homeEntryId,
    awayQualifier: m.awayEntryId,
    homeSource: m.homeSource
      ? { round: m.homeSource.round + maxMd, matchNo: m.homeSource.matchNo }
      : null,
    awaySource: m.awaySource
      ? { round: m.awaySource.round + maxMd, matchNo: m.awaySource.matchNo }
      : null,
  }));
  return [...out, ...ko];
}

export function groupByRound(matches: GeneratedMatch[]): {
  round: number;
  label: string;
  matches: GeneratedMatch[];
}[] {
  const map = new Map<number, GeneratedMatch[]>();
  for (const m of matches) {
    const list = map.get(m.round) ?? [];
    list.push(m);
    map.set(m.round, list);
  }
  return [...map.entries()]
    .sort((x, y) => x[0] - y[0])
    .map(([round, list]) => ({
      round,
      label: list[0].roundLabel,
      matches: [...list].sort((p, q) => p.matchNo - q.matchNo),
    }));
}

// The shape the database function expects.
export function toDatabaseJson(matches: GeneratedMatch[]) {
  return matches.map((m) => ({
    round: m.round,
    match_no: m.matchNo,
    round_label: m.roundLabel,
    home_entry_id: m.homeEntryId,
    away_entry_id: m.awayEntryId,
    home_source_round: m.homeSource?.round ?? null,
    home_source_match_no: m.homeSource?.matchNo ?? null,
    away_source_round: m.awaySource?.round ?? null,
    away_source_match_no: m.awaySource?.matchNo ?? null,
  }));
}
