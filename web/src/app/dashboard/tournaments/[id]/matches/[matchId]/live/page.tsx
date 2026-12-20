import { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getScoringContext } from "@/lib/scoringAccess";
import { UUID_PATTERN } from "@/lib/formState";
import { ENTRY_SELECT, entryName, type EntryRow } from "@/lib/entryMeta";
import { SAVED_MATCH_COLUMNS, savedMatchTitle, type SavedMatch } from "@/lib/fixtureDisplay";
import { parseEvents } from "@/lib/footballLive";
import { LiveConsole, type ConsolePlayer, type SideLineups } from "./LiveConsole";
import { Loading } from "@/components/Loading";
import { supabaseLoadError } from "@/lib/logSupabaseError";

async function LiveLoader({
  params,
}: {
  params: Promise<{ id: string; matchId: string }>;
}) {
  const { id, matchId } = await params;
  if (!UUID_PATTERN.test(id) || !UUID_PATTERN.test(matchId)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const ctx = await getScoringContext(supabase, id, matchId);
  if (!ctx || !user) notFound();
  const t = ctx.tournament;

  // Scorekeepers go back to their match list; organizers to the match page.
  const back = (
    <Link
      href={
        ctx.isOrganizer
          ? `/dashboard/tournaments/${t.id}/matches/${matchId}`
          : "/dashboard/matches"
      }
      className="text-sm font-semibold underline"
    >
      {ctx.isOrganizer ? "Back to match" : "Back to my matches"}
    </Link>
  );

  if (t.sport !== "football") {
    return (
      <div className="space-y-6">
        {back}
        <p className="border border-line bg-surface p-5 text-sm text-ink-2">
          Live event scoring is available for football only so far. Cricket and
          badminton are next. You can still enter a final result on the match page.
        </p>
      </div>
    );
  }

  const { data: matchData } = await supabase
    .from("matches")
    .select(SAVED_MATCH_COLUMNS)
    .eq("id", matchId)
    .eq("tournament_id", id)
    .maybeSingle();
  if (!matchData) notFound();
  const m = matchData as unknown as SavedMatch;

  const { data: entryData, error: entryError } = await supabase
    .from("entries")
    .select(ENTRY_SELECT)
    .eq("tournament_id", id);
  if (entryError) throw supabaseLoadError("dashboard.live.notloadentries", entryError, "Could not load entries");
  const entries = (entryData ?? []) as unknown as EntryRow[];
  const find = (entryId: string | null) => entries.find((e) => e.id === entryId) ?? null;
  const home = find(m.home_entry_id);
  const away = find(m.away_entry_id);

  if (!home || !away) {
    return (
      <div className="space-y-6">
        {back}
        <p className="border border-line bg-surface p-5 text-sm text-ink-2">
          Both sides of this match are not decided yet, so it cannot be scored live.
        </p>
      </div>
    );
  }

  const teamIds = [home.team?.id, away.team?.id].filter((x): x is string => !!x);
  const { data: memberData } = await supabase
    .from("team_members")
    .select("id, team_id, full_name, shirt_number")
    .in("team_id", teamIds)
    .eq("is_active", true)
    .order("shirt_number", { ascending: true });
  const players: ConsolePlayer[] = (
    (memberData ?? []) as { id: string; team_id: string; full_name: string; shirt_number: number | null }[]
  ).map((p) => ({
    id: p.id,
    name: p.full_name,
    shirt: p.shirt_number,
    side: p.team_id === home.team?.id ? "home" : "away",
  }));

  const { data: eventData, error: eventError } = await supabase
    .from("match_events")
    .select(
      "id, seq, type, side, minute, payload, created_at, voided_at, void_reason, player:team_members!match_events_player_id_fkey(full_name, shirt_number), assist:team_members!match_events_assist_player_id_fkey(full_name), other:team_members!match_events_other_player_id_fkey(full_name)"
    )
    .eq("match_id", matchId)
    .order("seq", { ascending: true });
  if (eventError) throw supabaseLoadError("dashboard.live.dnotloadevents", eventError, "Could not load events");
  const events = parseEvents(
    ((eventData ?? []) as unknown as Record<string, unknown>[]).map((r) => ({
      id: r.id,
      seq: r.seq,
      type: r.type,
      side: r.side,
      minute: r.minute,
      player: (r.player as { full_name?: string } | null)?.full_name ?? null,
      shirt: (r.player as { shirt_number?: number } | null)?.shirt_number ?? null,
      assist: (r.assist as { full_name?: string } | null)?.full_name ?? null,
      other: (r.other as { full_name?: string } | null)?.full_name ?? null,
      payload: r.payload,
      createdAt: r.created_at,
      voidedAt: (r.voided_at as string | null) ?? null,
      voidReason: (r.void_reason as string | null) ?? null,
    }))
  );

  const { data: lineupRows } = await supabase
    .from("match_lineups")
    .select("side, player_id, is_starter")
    .eq("match_id", matchId);
  const initialLineups: SideLineups = {
    home: { starters: [], bench: [] },
    away: { starters: [], bench: [] },
  };
  for (const r of (lineupRows ?? []) as { side: string; player_id: string; is_starter: boolean }[]) {
    if (r.side !== "home" && r.side !== "away") continue;
    (r.is_starter ? initialLineups[r.side].starters : initialLineups[r.side].bench).push(r.player_id);
  }

  const { data: sessionData } = await supabase
    .from("scoring_sessions")
    .select("user_id, last_seen")
    .eq("match_id", matchId)
    .maybeSingle();
  const session = sessionData as { user_id: string; last_seen: string } | null;
  // Request-time clock: the HTTP Date header is the server's send time, so
  // the render stays pure and freshness is still measured server-side.
  const serverNow = Date.parse((await headers()).get("date") ?? "") || 0;
  const fresh = session ? serverNow - new Date(session.last_seen).getTime() < 120000 : false;
  const hasControl = !!session && fresh && session.user_id === user.id;
  const otherActive = !!session && fresh && session.user_id !== user.id;

  // Who may cancel a specific goal or confirm a result: the tournament owner
  // or a manager. Role values use underscores (organization_owner,
  // tournament_owner, tournament_manager) — they must match the database
  // exactly, or this query silently finds nothing and hides the controls.
  // Workspace organizers always count as managers; the database is the final
  // authority.
  let canManage = ctx.isOrganizer;
  if (!canManage) {
    const { data: mgrRoles } = await supabase
      .from("role_assignments")
      .select("role")
      .eq("user_id", user.id)
      .in("role", ["organization_owner", "tournament_owner", "tournament_manager"])
      .eq("tournament_id", id);
    canManage = (mgrRoles?.length ?? 0) > 0;
  }

  return (
    <div className="space-y-8">
      <header>
        {back}
        <p className="mt-3 text-xs font-semibold uppercase tracking-widest text-muted">
          {t.name} · {savedMatchTitle(t.format, m)}
        </p>
        <h1 className="mt-1 font-display text-4xl font-black uppercase leading-none tracking-tight sm:text-5xl">
          Live scoring
        </h1>
      </header>

      {m.status !== "scheduled" && m.status !== "live" ? (
        <p className="border border-line bg-surface p-5 text-sm text-ink-2">
          This match is finished or its result has been saved, so live scoring is closed. Open the
          match page to review the result. To correct a confirmed result, reopen it there.
        </p>
      ) : null}

      <LiveConsole
        tournamentId={t.id}
        matchId={m.id}
        homeName={entryName(home)}
        awayName={entryName(away)}
        isKnockout={t.format === "single_elimination"}
        players={players}
        events={events}
        hasControl={hasControl}
        otherActive={otherActive}
        canManage={canManage}
        matchStatus={m.status}
        serverTime={new Date(serverNow).toISOString()}
        settings={{
          matchMinutes: t.match_minutes ?? 90,
          extraTimeMinutes: t.extra_time_minutes ?? 0,
          playersPerSide: t.players_per_side ?? 11,
        }}
        publicUrl={t.status === "published" ? `/t/${t.slug}/live/${m.id}` : null}
        lineups={initialLineups}
      />
    </div>
  );
}

export default function LivePage({
  params,
}: {
  params: Promise<{ id: string; matchId: string }>;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <LiveLoader params={params} />
    </Suspense>
  );
}
