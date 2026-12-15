import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN } from "@/lib/formState";
import { ButtonLink } from "@/components/Button";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { RoundList } from "@/components/dashboard/RoundList";
import { ENTRY_SELECT, entryName, type EntryRow } from "@/lib/entryMeta";
import { formatInfo } from "@/lib/tournamentMeta";
import { resultText, type ResultLike } from "@/lib/resultDisplay";
import {
  defaultSeed,
  fingerprint,
  generateFixtures,
  type SeedMode,
} from "@/lib/fixtureGenerator";
import {
  SAVED_MATCH_COLUMNS,
  previewRounds,
  savedRounds,
  type SavedMatch,
} from "@/lib/fixtureDisplay";
import { CreateFixturesForm, ResetFixtures } from "./FixtureControls";
import { AdvanceQualifiers } from "./AdvanceQualifiers";
import { inputClass } from "@/components/dashboard/FormField";
import { Loading } from "@/components/Loading";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
}

async function FixturesLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID_PATTERN.test(id)) notFound();

  const supabase = await createClient();
  const t = await getOwnTournament(supabase, id);
  if (!t) notFound();

  const { data: matchData, error: matchError } = await supabase
    .from("matches")
    .select(SAVED_MATCH_COLUMNS)
    .eq("tournament_id", id)
    .order("round", { ascending: true })
    .order("match_no", { ascending: true });
  if (matchError) throw new Error("Could not load fixtures");
  const saved = (matchData ?? []) as unknown as SavedMatch[];

  const { data: entryData, error: entryError } = await supabase
    .from("entries")
    .select(ENTRY_SELECT)
    .eq("tournament_id", id)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (entryError) throw new Error("Could not load entries");
  const entries = (entryData ?? []) as unknown as EntryRow[];
  const nameById = new Map(entries.map((e) => [e.id, entryName(e)]));

  const resultTextById = new Map<string, string>();
  if (saved.length > 0) {
    const { data: resData, error: resError } = await supabase
      .from("match_results")
      .select("match_id, outcome, decided_by, home_score, away_score, details")
      .in(
        "match_id",
        saved.map((m) => m.id)
      );
    if (resError) throw new Error("Could not load results");
    for (const r of (resData ?? []) as unknown as (ResultLike & { match_id: string })[]) {
      resultTextById.set(r.match_id, resultText(t.sport, r));
    }
  }
  const labelOf = (entryId: string) => nameById.get(entryId) ?? "Unknown entry";

  const format = formatInfo(t.format)?.label ?? t.format;
  const header = (
    <header>
      <Link href={`/dashboard/tournaments/${t.id}`} className="text-sm font-semibold underline">
        Back to {t.name}
      </Link>
      <p className="mt-3 text-xs font-semibold uppercase tracking-widest text-muted">{format}</p>
      <h1 className="mt-1 font-display text-5xl font-black uppercase tracking-tight">
        Fixtures
      </h1>
    </header>
  );

  // 1. Fixtures already exist: show them, never regenerate silently.
  if (saved.length > 0) {
    const canReset = saved.every((m) => m.status === "scheduled");
    return (
      <div className="space-y-10">
        {header}
        <p className="text-sm text-ink-2">
          {saved.length} {saved.length === 1 ? "match" : "matches"} saved. Open a
          match to enter its result or change its kick-off time.
          {saved.some((m) => !m.scheduled_at)
            ? " Some matches do not have a kick-off time yet."
            : ""}
        </p>
        <RoundList
          rounds={savedRounds(saved, t.format, labelOf, {
            hrefFor: (matchId) => `/dashboard/tournaments/${t.id}/matches/${matchId}`,
            scoreFor: (matchId) => resultTextById.get(matchId),
          })}
        />
        {t.format === "groups" &&
          saved.some((m) => m.home_qualifier || m.away_qualifier) && (
            <AdvanceQualifiers tournamentId={t.id} />
          )}
        {canReset ? (
          <ResetFixtures tournamentId={t.id} />
        ) : (
          <p className="border border-line bg-surface p-5 text-sm text-ink-2">
            Some matches have already started, so these fixtures can no longer be reset.
          </p>
        )}
      </div>
    );
  }

  // 2. Not enough approved entries.
  const approved = entries.filter((e) => e.status === "approved");
  if (approved.length < 2) {
    return (
      <div className="space-y-10">
        {header}
        <EmptyState
          title="Approve at least 2 entries"
          text={`Fixtures are built from approved entries. This tournament has ${approved.length} approved ${approved.length === 1 ? "entry" : "entries"}.`}
          action={
            <ButtonLink href={`/dashboard/tournaments/${t.id}/entries`} variant="accent">
              Manage entries
            </ButtonLink>
          }
        />
      </div>
    );
  }

  // 3. Group stage: the group settings must make sense for these entries.
  const isGroups = t.format === "groups";
  const groupCount = t.group_count ?? 0;
  const qualifyPerGroup = t.qualify_per_group ?? 0;
  if (
    isGroups &&
    (groupCount < 2 ||
      groupCount > 8 ||
      (qualifyPerGroup !== 1 && qualifyPerGroup !== 2) ||
      approved.length < groupCount * 2)
  ) {
    return (
      <div className="space-y-10">
        {header}
        <EmptyState
          title="Set up the groups"
          text={`A group stage needs 2 to 8 groups with at least 2 entries per group (so at least ${Math.max(4, groupCount * 2)} approved entries), and 1 or 2 qualifiers per group. Right now: ${groupCount || "no"} group(s), ${qualifyPerGroup || "no"} qualifier(s), ${approved.length} approved entries.`}
          action={
            <ButtonLink href={`/dashboard/tournaments/${t.id}/edit`} variant="accent">
              Edit tournament
            </ButtonLink>
          }
        />
      </div>
    );
  }

  // 4. Preview, then save.
  const approvedIds = approved.map((e) => e.id);
  const entryKey = fingerprint(approvedIds);
  const parsedSeed = Number.parseInt(first(sp.seed), 10);
  const seed =
    Number.isInteger(parsedSeed) && parsedSeed >= 1 && parsedSeed <= 2147483646
      ? parsedSeed
      : defaultSeed(`${t.id}:${entryKey}`);
  const mode: SeedMode = first(sp.mode) === "entered" ? "entered" : "random";
  const isRoundRobin = t.format === "round_robin";
  const double = isRoundRobin && first(sp.double) === "1";

  const matches = generateFixtures(t.format, approvedIds, {
    seedMode: mode,
    seed,
    doubleRoundRobin: double,
    groupCount,
    qualifyPerGroup,
  });

  const nextShuffle = new URLSearchParams({ mode, seed: String(seed + 1) });
  if (double) nextShuffle.set("double", "1");

  return (
    <div className="space-y-10">
      {header}

      <section aria-labelledby="options" className="border border-line bg-surface p-5">
        <h2 id="options" className="font-semibold">
          Preview options
        </h2>
        <p className="mt-1 text-sm text-ink-2">
          Nothing is saved until you press Create. {approved.length} approved entries.
        </p>
        <form method="get" className="mt-4 flex flex-wrap items-end gap-4">
          <label className="text-sm font-semibold">
            Seeding
            <select name="mode" defaultValue={mode} className={`${inputClass} mt-1.5`}>
              <option value="random">Random draw</option>
              <option value="entered">Order entered (first entry = top seed)</option>
            </select>
          </label>
          {isRoundRobin && (
            <label className="flex items-center gap-2 pb-3 text-sm font-semibold">
              <input type="checkbox" name="double" value="1" defaultChecked={double} />
              Home and away (double round robin)
            </label>
          )}
          <label className="text-sm font-semibold">
            Draw number
            <input
              name="seed"
              type="number"
              min={1}
              max={2147483646}
              defaultValue={seed}
              className={`${inputClass} mt-1.5 w-40`}
            />
          </label>
          <button
            type="submit"
            className="h-11 rounded-sm border border-line bg-surface px-4 text-sm font-semibold hover:bg-canvas"
          >
            Update preview
          </button>
          <Link
            href={`?${nextShuffle.toString()}`}
            className="pb-3 text-sm font-semibold underline"
          >
            Try another draw
          </Link>
        </form>
      </section>

      <section aria-labelledby="preview">
        <h2 id="preview" className="text-xs font-semibold uppercase tracking-widest text-muted">
          Preview: {matches.length} matches
        </h2>
        <div className="mt-4">
          <RoundList rounds={previewRounds(matches, t.format, labelOf)} />
        </div>
      </section>

      <CreateFixturesForm
        tournamentId={t.id}
        seed={seed}
        mode={mode}
        double={double}
        entryKey={entryKey}
        matchCount={matches.length}
      />
    </div>
  );
}

export default function FixturesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <FixturesLoader params={params} searchParams={searchParams} />
    </Suspense>
  );
}
