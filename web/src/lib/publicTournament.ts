import { cache } from "react";
import { notFound } from "next/navigation";
import { createPublicClient as createClient } from "@/lib/supabase/public";
import { logSupabaseError, supabaseLoadError } from "@/lib/logSupabaseError";
import {
  TOURNAMENT_COLUMNS,
  sportInfo,
  type Tournament,
} from "@/lib/tournamentMeta";
import { computeStandings, type StandingResult } from "@/lib/standings";
import {
  computeRegistrationState,
  type RegistrationState,
} from "@/lib/registration";

export { SLUG_RE } from "@/lib/publicUrl";
import { SLUG_RE } from "@/lib/publicUrl";

export type PublicFixture = {
  round: number;
  match_no: number;
  round_label: string;
  home_name: string;
  away_name: string;
  status: string;
  match_id: string;
  group_label: string | null;
  scheduled_at: string | null;
};

export type PublicResult = {
  round: number;
  match_no: number;
  round_label: string;
  home_name: string;
  away_name: string;
  outcome: string;
  decided_by: string;
  home_score: number | null;
  away_score: number | null;
  details: Record<string, unknown> | null;
  motm_name: string | null;
  group_label: string | null;
};

export type StandingTable = {
  label: string | null;
  rows: ReturnType<typeof computeStandings>;
};

export type PublicOrganizer = {
  org_id: string;
  org_name: string;
  org_logo_url: string | null;
  org_location: string | null;
  org_description: string | null;
  organizer_name: string;
  organizer_avatar_url: string | null;
  organizer_bio: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  facebook_url: string | null;
  instagram_url: string | null;
  youtube_url: string | null;
  website_url: string | null;
};

export type PublicTournamentData = Awaited<
  ReturnType<typeof loadPublicTournament>
>;

/**
 * One cached load per request for every public /t/[slug] page: the layout,
 * overview, fixtures, standings, results and live pages all share it.
 * Only PUBLISHED tournaments are ever returned. Throws notFound() otherwise.
 */
export const loadPublicTournament = cache(async (slug: string) => {
  if (!SLUG_RE.test(slug) || slug.length > 80) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tournaments")
    .select(TOURNAMENT_COLUMNS)
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (error) throw supabaseLoadError("public.tournament", error, "Could not load tournament");
  if (!data) notFound();
  const t = data as unknown as Tournament;
  const sport = sportInfo(t.sport);

  // Tolerant: until migration 0012 has run, the RPC does not exist — the
  // public hub must keep working without the organizer block.
  let organizer: PublicOrganizer | null = null;
  const { data: organizerData, error: organizerError } = await supabase.rpc(
    "public_organizer",
    { p_org_id: t.organization_id }
  );
  if (organizerError) logSupabaseError("public.organizer", organizerError);
  if (!organizerError) {
    organizer = ((organizerData ?? [])[0] ?? null) as PublicOrganizer | null;
  }

  const { data: fixtureData } = await supabase.rpc("public_fixtures", {
    p_slug: slug,
  });
  const fixtures = (fixtureData ?? []) as PublicFixture[];

  // Capacity count for the registration panel (RPC arrives with the online
  // registration migration; stay tolerant so the public hub keeps working).
  let registered = 0;
  const { data: countData, error: countError } = await supabase.rpc(
    "public_entry_count",
    { p_tournament: t.id }
  );
  if (countError) logSupabaseError("public.registered_count", countError);
    if (!countError && typeof countData === "number") registered = countData;

  // "Today" in Bangladesh time — deadlines are inclusive of their day.
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
  }).format(new Date());
  const registration: {
    state: RegistrationState;
    registered: number;
    maxEntries: number | null;
    deadline: string | null;
    opensAt: string | null;
  } = {
    state: computeRegistrationState({
      today,
      nowIso: new Date().toISOString(),
      deadline: t.registration_deadline,
      opensAt: t.registration_opens_at,
      maxEntries: t.max_entries,
      registered,
    }),
    registered,
    maxEntries: t.max_entries,
    deadline: t.registration_deadline,
    opensAt: t.registration_opens_at,
  };

  const { data: resultData } = await supabase.rpc("public_results", {
    p_slug: slug,
  });
  const results = (resultData ?? []) as PublicResult[];

  const live = fixtures.filter((f) => f.status === "live");
  const upcoming = fixtures
    .filter((f) => f.status === "scheduled")
    .sort((a, b) =>
      (a.scheduled_at ?? "9999-12-31").localeCompare(
        b.scheduled_at ?? "9999-12-31"
      )
    );

  const rounds = new Map<number, { label: string; items: PublicFixture[] }>();
  for (const f of fixtures) {
    const r = rounds.get(f.round) ?? { label: f.round_label, items: [] };
    r.items.push(f);
    rounds.set(f.round, r);
  }

  const toStanding = (r: PublicResult): StandingResult => ({
    homeKey: r.home_name,
    awayKey: r.away_name,
    outcome: r.outcome,
    homeScore: r.home_score,
    awayScore: r.away_score,
    decidedBy: r.decided_by,
    details: r.details,
  });
  const namesIn = (list: { home_name: string; away_name: string }[]) => {
    const s = new Set<string>();
    for (const x of list) {
      if (x.home_name !== "To be decided") s.add(x.home_name);
      if (x.away_name !== "To be decided") s.add(x.away_name);
    }
    return s;
  };
  const competitors = (names: Set<string>) =>
    [...names].map((n) => ({ key: n, name: n }));

  let standingTables: StandingTable[] = [];
  if (t.format === "round_robin") {
    const teamNames = namesIn(fixtures);
    if (teamNames.size > 0) {
      standingTables = [
        {
          label: null,
          rows: computeStandings(
            t.sport,
            competitors(teamNames),
            results.map(toStanding)
          ),
        },
      ];
    }
  } else if (t.format === "groups") {
    const groups = [
      ...new Set(
        fixtures.map((f) => f.group_label).filter((g): g is string => !!g)
      ),
    ].sort();
    standingTables = groups
      .map((g) => {
        const gNames = namesIn(fixtures.filter((f) => f.group_label === g));
        const gResults = results.filter((r) => r.group_label === g);
        return {
          label: `Group ${g}`,
          rows: computeStandings(
            t.sport,
            competitors(gNames),
            gResults.map(toStanding)
          ),
        };
      })
      .filter((table) => table.rows.length > 0);
  }

  return {
    t,
    sport,
    organizer,
    fixtures,
    results,
    live,
    upcoming,
    rounds,
    standingTables,
    registration,
  };
});
