// DEMO DATA ONLY. Every team, venue and score here is invented.
// Real tournament data will come from the database.

export type StandingRow = {
  team: string;
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
};

export type DemoResult = {
  round: number;
  home: string;
  away: string;
  hg: number;
  ag: number;
};

export type DemoFixture = {
  id: string;
  slot: string;
  home: string;
  away: string;
  venue: string;
  status: "scheduled" | "live" | "completed";
  score?: [number, number];
};

export type FixtureGroup = { title: string; fixtures: DemoFixture[] };

export const demoTeams = [
  "Northgate FC",
  "Harbor United",
  "Eastfield Rovers",
  "Lakeside Athletic",
  "Millbrook Town",
  "Ridgeway SC",
];

export const demoResults: DemoResult[] = [
  { round: 1, home: "Northgate FC", away: "Harbor United", hg: 2, ag: 1 },
  { round: 1, home: "Eastfield Rovers", away: "Lakeside Athletic", hg: 0, ag: 0 },
  { round: 1, home: "Millbrook Town", away: "Ridgeway SC", hg: 1, ag: 3 },
  { round: 2, home: "Harbor United", away: "Eastfield Rovers", hg: 1, ag: 1 },
  { round: 2, home: "Lakeside Athletic", away: "Millbrook Town", hg: 2, ag: 0 },
  { round: 2, home: "Ridgeway SC", away: "Northgate FC", hg: 0, ag: 2 },
  { round: 3, home: "Northgate FC", away: "Lakeside Athletic", hg: 1, ag: 1 },
  { round: 3, home: "Eastfield Rovers", away: "Ridgeway SC", hg: 2, ag: 1 },
  { round: 3, home: "Millbrook Town", away: "Harbor United", hg: 0, ag: 1 },
];

// Demo-only calculation. Real standings will be calculated on the server
// from approved match results.
export function computeStandings(
  results: DemoResult[],
  teams: string[]
): StandingRow[] {
  const table = new Map<string, StandingRow>(
    teams.map((team) => [
      team,
      { team, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0 },
    ])
  );

  for (const r of results) {
    const home = table.get(r.home);
    const away = table.get(r.away);
    if (!home || !away) continue;
    home.p += 1;
    away.p += 1;
    home.gf += r.hg;
    home.ga += r.ag;
    away.gf += r.ag;
    away.ga += r.hg;
    if (r.hg > r.ag) {
      home.w += 1;
      away.l += 1;
      home.pts += 3;
    } else if (r.hg < r.ag) {
      away.w += 1;
      home.l += 1;
      away.pts += 3;
    } else {
      home.d += 1;
      away.d += 1;
      home.pts += 1;
      away.pts += 1;
    }
  }

  const rows = Array.from(table.values());
  for (const row of rows) row.gd = row.gf - row.ga;
  return rows.sort(
    (a, b) =>
      b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.team.localeCompare(b.team)
  );
}

export const demoStandings = computeStandings(demoResults, demoTeams);

const round3Slots = ["Fri 16:00", "Fri 18:00", "Fri 18:00"];
const round3Venues = ["Ground A", "Ground B", "Ground A"];

export const demoFixtureGroups: FixtureGroup[] = [
  {
    title: "Round 4",
    fixtures: [
      {
        id: "r4-1",
        slot: "Sat 10:00",
        home: "Harbor United",
        away: "Ridgeway SC",
        venue: "Ground A",
        status: "live",
        score: [1, 2],
      },
      {
        id: "r4-2",
        slot: "Sat 12:00",
        home: "Lakeside Athletic",
        away: "Eastfield Rovers",
        venue: "Ground B",
        status: "scheduled",
      },
      {
        id: "r4-3",
        slot: "Sat 14:00",
        home: "Millbrook Town",
        away: "Northgate FC",
        venue: "Ground A",
        status: "scheduled",
      },
    ],
  },
  {
    title: "Round 3 results",
    fixtures: demoResults
      .filter((r) => r.round === 3)
      .map((r, i) => ({
        id: `r3-${i}`,
        slot: round3Slots[i],
        home: r.home,
        away: r.away,
        venue: round3Venues[i],
        status: "completed" as const,
        score: [r.hg, r.ag] as [number, number],
      })),
  },
];

export const demoLiveMatch = {
  competition: "Riverside Cup",
  round: "Round 4",
  venue: "Ground A",
  minute: 67,
  home: "Harbor United",
  away: "Ridgeway SC",
  homeScore: 1,
  awayScore: 2,
  events: [
    { minute: 12, side: "away", kind: "goal", note: "Goal, #9" },
    { minute: 31, side: "home", kind: "goal", note: "Goal, #7" },
    { minute: 44, side: "home", kind: "yellow", note: "Yellow card, #4" },
    { minute: 58, side: "away", kind: "goal", note: "Goal, #11" },
    { minute: 66, side: "away", kind: "yellow", note: "Yellow card, #6" },
  ] as {
    minute: number;
    side: "home" | "away";
    kind: "goal" | "yellow";
    note: string;
  }[],
};

export const demoTournaments = [
  { name: "Riverside Cup", sport: "Football", meta: "6 teams", status: "live" },
  { name: "Inter-House Badminton", sport: "Badminton", meta: "24 entries", status: "draft" },
  { name: "Campus Cricket Series", sport: "Cricket", meta: "8 teams", status: "published" },
] as {
  name: string;
  sport: "Football" | "Cricket" | "Badminton";
  meta: string;
  status: "draft" | "published" | "live" | "completed";
}[];

export const demoAttention = [
  { count: 3, text: "registrations awaiting review" },
  { count: 2, text: "results awaiting approval" },
  { count: 1, text: "scheduling clash to resolve" },
];
