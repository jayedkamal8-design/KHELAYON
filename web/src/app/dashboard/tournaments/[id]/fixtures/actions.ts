"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN, type ActionState } from "@/lib/formState";
import {
  fingerprint,
  generateFixtures,
  toDatabaseJson,
  type SeedMode,
} from "@/lib/fixtureGenerator";
import { ENTRY_SELECT, entryName, type EntryRow } from "@/lib/entryMeta";
import {
  SAVED_MATCH_COLUMNS,
  type SavedMatch,
} from "@/lib/fixtureDisplay";
import { computeStandings, type StandingResult } from "@/lib/standings";

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export async function createFixtures(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const tournamentId = text(formData, "tournamentId");
  const seed = Number.parseInt(text(formData, "seed"), 10);
  const mode = text(formData, "mode");
  const entryKey = text(formData, "entryKey");
  if (
    !UUID_PATTERN.test(tournamentId) ||
    !Number.isInteger(seed) ||
    seed < 1 ||
    seed > 2147483646 ||
    (mode !== "random" && mode !== "entered")
  ) {
    return { ok: false, message: "Invalid request." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const t = await getOwnTournament(supabase, tournamentId);
  if (!t) return { ok: false, message: "Tournament not found." };

  // Same entries, same order as the preview page.
  const { data, error } = await supabase
    .from("entries")
    .select("id")
    .eq("tournament_id", t.id)
    .eq("status", "approved")
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) return { ok: false, message: "Entries could not be loaded." };
  const ids = ((data ?? []) as { id: string }[]).map((r) => r.id);

  if (fingerprint(ids) !== entryKey) {
    return {
      ok: false,
      message:
        "The approved entries changed since the preview. Please review the preview again.",
    };
  }
  if (ids.length < 2) {
    return { ok: false, message: "At least 2 approved entries are needed." };
  }

  const groupCount = t.group_count ?? 0;
  const qualifyPerGroup = t.qualify_per_group ?? 0;
  const customGroups = (t.custom_groups ?? null) as Record<string, string> | null;
  if (t.format === "groups" && qualifyPerGroup !== 1 && qualifyPerGroup !== 2) {
    return {
      ok: false,
      message: "Qualifiers per group must be 1 or 2 (Edit tournament → Group settings).",
    };
  }
  if (t.format === "groups" && customGroups) {
    const missing = ids.filter((id) => !(id in customGroups));
    if (missing.length > 0) {
      return {
        ok: false,
        message: `The group assignment is out of date (${missing.length} entr${
          missing.length > 1 ? "ies have" : "y has"
        } no group). Save the group card again.`,
      };
    }
    const counts = new Map<string, number>();
    for (const id of ids) {
      const g = customGroups[id];
      counts.set(g, (counts.get(g) ?? 0) + 1);
    }
    if (counts.size < 2) {
      return { ok: false, message: "Use at least 2 groups." };
    }
    const small = [...counts.entries()].filter(([, n]) => n < 2);
    if (small.length > 0) {
      return {
        ok: false,
        message: `Each group needs at least 2 teams — too small: ${small
          .map(([g, n]) => `Group ${g} (${n})`)
          .join(", ")}.`,
      };
    }
  } else if (
    t.format === "groups" &&
    (groupCount < 2 ||
      groupCount > 8 ||
      ids.length < groupCount * 2)
  ) {
    return {
      ok: false,
      message:
        "The group settings do not fit these entries: choose 2 to 8 groups with at least 2 approved entries per group (Edit tournament → Group settings), or save a custom group card.",
    };
  }

  const matches = generateFixtures(t.format, ids, {
    seedMode: mode as SeedMode,
    seed,
    doubleRoundRobin: text(formData, "double") === "1" && t.format === "round_robin",
    groupCount,
    qualifyPerGroup,
    customGroups: customGroups ?? undefined,
  });
  if (matches.length === 0) {
    return { ok: false, message: "No fixtures could be generated." };
  }

  // Group stage uses its own creation function (create_fixtures rejects the
  // group payload: knockout slots have no entries/sources until the groups
  // finish, and it may whitelist formats). Group labels and qualifier codes
  // travel in the same payload.
  const dbMatches = toDatabaseJson(matches);
  const isGroups = t.format === "groups";
  const payload = isGroups
    ? dbMatches.map((m, i) => ({
        ...m,
        group_label: matches[i].groupLabel ?? null,
        home_qualifier: matches[i].homeQualifier ?? null,
        away_qualifier: matches[i].awayQualifier ?? null,
      }))
    : dbMatches;
  const rpcName = isGroups ? "create_group_fixtures" : "create_fixtures";
  const { error: rpcError } = await supabase.rpc(rpcName, {
    p_tournament: t.id,
    p_matches: payload,
  });

  if (rpcError) {
    console.error(
      "createFixtures rpc failed:",
      rpcName,
      rpcError.code,
      rpcError.message
    );
    if (rpcError.code === "23505") {
      return {
        ok: false,
        message: "Fixtures already exist for this tournament. Nothing was changed.",
      };
    }
    // P0001 = our own RAISE EXCEPTION messages; they are safe to show.
    if (rpcError.code === "P0001") {
      return { ok: false, message: rpcError.message };
    }
    // Anything else: show the real reason (this is the organizer's own
    // dashboard) — the old permission wording hid SQL errors such as the
    // create_group_fixtures signature mismatch.
    return {
      ok: false,
      message: `The fixtures could not be saved: ${rpcError.message}`.slice(
        0,
        320
      ),
    };
  }

  // Optional: give every match a kick-off time (first match at startWhen,
  // then one every gapMinutes, in round/match order).
  const startWhen = text(formData, "startWhen");
  if (startWhen !== "") {
    const when = new Date(startWhen);
    if (Number.isNaN(when.getTime())) {
      return {
        ok: false,
        message:
          "Fixtures were saved, but the kick-off start was not a valid date. Set times on the individual matches.",
      };
    }
    const gapRaw = text(formData, "gapMinutes");
    const gap = gapRaw === "" ? 60 : Number.parseInt(gapRaw, 10);
    if (!Number.isInteger(gap) || gap < 1 || gap > 1440) {
      return {
        ok: false,
        message:
          "Fixtures were saved, but minutes between matches must be 1 to 1440. Set times on the individual matches.",
      };
    }
    const { error: schedError } = await supabase.rpc("schedule_fixtures", {
      p_tournament: t.id,
      p_start: when.toISOString(),
      p_gap_minutes: gap,
    });
    if (schedError) {
      return {
        ok: false,
        message:
          "Fixtures were created, but the kick-off times could not be set. You can set a time on each match page.",
      };
    }
  }

  revalidatePath(`/dashboard/tournaments/${t.id}/fixtures`);
  revalidatePath(`/dashboard/tournaments/${t.id}`);
  redirect(`/dashboard/tournaments/${t.id}/fixtures`);
}

export async function resetFixtures(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const tournamentId = text(formData, "tournamentId");
  if (!UUID_PATTERN.test(tournamentId)) {
    return { ok: false, message: "Invalid request." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase.rpc("reset_fixtures", { p_tournament: tournamentId });
  if (error) {
    return {
      ok: false,
      message:
        "Fixtures could not be reset. They can only be reset by the tournament owner or manager, and only before any match has started.",
    };
  }

  revalidatePath(`/dashboard/tournaments/${tournamentId}/fixtures`);
  revalidatePath(`/dashboard/tournaments/${tournamentId}`);
  return { ok: true, message: "Fixtures removed. You can generate new ones." };
}

// Fills the knockout slots from the finished group tables: the top
// qualify_per_group teams of every group (same tie-breakers as the standings
// page) are written into the matches that carry qualifier codes.
export async function advanceQualifiers(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const tournamentId = text(formData, "tournamentId");
  if (!UUID_PATTERN.test(tournamentId)) {
    return { ok: false, message: "Invalid request." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const t = await getOwnTournament(supabase, tournamentId);
  if (!t) return { ok: false, message: "Tournament not found." };
  if (t.format !== "groups") {
    return { ok: false, message: "This tournament does not use groups." };
  }
  const qualify = t.qualify_per_group ?? 0;
  if (qualify !== 1 && qualify !== 2) {
    return {
      ok: false,
      message: "Qualifiers per group must be 1 or 2 (Edit tournament → Group settings).",
    };
  }

  const { data: matchData, error: matchError } = await supabase
    .from("matches")
    .select(SAVED_MATCH_COLUMNS)
    .eq("tournament_id", t.id)
    .order("round", { ascending: true })
    .order("match_no", { ascending: true });
  if (matchError) return { ok: false, message: "The fixtures could not be loaded." };
  const matches = (matchData ?? []) as unknown as SavedMatch[];

  const groupMatches = matches.filter((m) => m.group_label);
  if (groupMatches.length === 0) {
    return { ok: false, message: "No group fixtures exist yet." };
  }

  const { data: resultData, error: resultError } = await supabase
    .from("match_results")
    .select("match_id, outcome, decided_by, home_score, away_score, details")
    .in(
      "match_id",
      groupMatches.map((m) => m.id)
    )
    .not("confirmed_at", "is", null);
  if (resultError) return { ok: false, message: "The results could not be loaded." };

  const playedIds = new Set(
    ((resultData ?? []) as { match_id: string }[]).map((r) => r.match_id)
  );
  const missing = groupMatches.filter((m) => !playedIds.has(m.id));
  if (missing.length > 0) {
    return {
      ok: false,
      message: `${missing.length} group match${
        missing.length > 1 ? "es still need" : " still needs"
      } a confirmed result before the knockout can be filled.`,
    };
  }

  const { data: entryData, error: entryError } = await supabase
    .from("entries")
    .select(ENTRY_SELECT)
    .eq("tournament_id", t.id);
  if (entryError) return { ok: false, message: "The entries could not be loaded." };
  const nameById = new Map(
    ((entryData ?? []) as unknown as EntryRow[]).map((e) => [e.id, entryName(e)])
  );

  const matchById = new Map(matches.map((m) => [m.id, m]));

  // Group membership from the group matches themselves.
  const membersByGroup = new Map<string, Set<string>>();
  for (const m of groupMatches) {
    const g = m.group_label as string;
    const set = membersByGroup.get(g) ?? new Set<string>();
    if (m.home_entry_id) set.add(m.home_entry_id);
    if (m.away_entry_id) set.add(m.away_entry_id);
    membersByGroup.set(g, set);
  }

  // Confirmed results, with the group of each one.
  type Row = {
    match_id: string;
    outcome: string;
    decided_by: string;
    home_score: number | null;
    away_score: number | null;
    details: Record<string, unknown> | null;
  };
  const groupResults = new Map<string, StandingResult[]>();
  for (const r of (resultData ?? []) as unknown as Row[]) {
    const m = matchById.get(r.match_id);
    if (!m || !m.group_label || !m.home_entry_id || !m.away_entry_id) continue;
    const list = groupResults.get(m.group_label) ?? [];
    list.push({
      homeKey: m.home_entry_id,
      awayKey: m.away_entry_id,
      outcome: r.outcome,
      homeScore: r.home_score,
      awayScore: r.away_score,
      decidedBy: r.decided_by,
      details: r.details,
    });
    groupResults.set(m.group_label, list);
  }

  // Top N of every group → qualifier code → entry id.
  const advanced = new Map<string, string>();
  for (const [g, members] of membersByGroup) {
    const competitors = [...members].map((k) => ({
      key: k,
      name: nameById.get(k) ?? "Unknown entry",
    }));
    const rows = computeStandings(
      t.sport,
      competitors,
      groupResults.get(g) ?? []
    );
    rows.slice(0, qualify).forEach((row, i) => {
      advanced.set(`${g}${i + 1}`, row.key);
    });
  }

  const updates: Record<string, unknown>[] = [];
  for (const m of matches) {
    if (!m.home_qualifier && !m.away_qualifier) continue;
    const slot: Record<string, unknown> = {
      round: m.round,
      match_no: m.match_no,
    };
    if (m.home_qualifier) {
      const entry = advanced.get(m.home_qualifier);
      if (!entry) {
        return {
          ok: false,
          message: `Could not find position ${m.home_qualifier} in the group tables. Check the group fixtures.`,
        };
      }
      slot.home_entry = entry;
    }
    if (m.away_qualifier) {
      const entry = advanced.get(m.away_qualifier);
      if (!entry) {
        return {
          ok: false,
          message: `Could not find position ${m.away_qualifier} in the group tables. Check the group fixtures.`,
        };
      }
      slot.away_entry = entry;
    }
    updates.push(slot);
  }
  if (updates.length === 0) {
    return { ok: false, message: "No knockout slots to fill." };
  }

  const { error: rpcError } = await supabase.rpc("set_match_slots", {
    p_tournament: t.id,
    p_slots: updates,
  });
  if (rpcError) {
    return {
      ok: false,
      message:
        rpcError.code === "P0001"
          ? rpcError.message
          : "The knockout could not be filled. You may not have permission.",
    };
  }

  revalidatePath(`/dashboard/tournaments/${t.id}/fixtures`);
  revalidatePath(`/dashboard/tournaments/${t.id}/standings`);
  return {
    ok: true,
    message: `${updates.length} knockout match${
      updates.length > 1 ? "es were" : " was"
    } filled from the group tables.`,
  };
}

// Saves the organizer's own group assignment { entryId: "A" } (or clears it
// to restore the automatic draw).
export async function saveCustomGroups(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const tournamentId = text(formData, "tournamentId");
  if (!UUID_PATTERN.test(tournamentId)) {
    return { ok: false, message: "Invalid request." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const t = await getOwnTournament(supabase, tournamentId);
  if (!t) return { ok: false, message: "Tournament not found." };
  if (t.format !== "groups") {
    return { ok: false, message: "Only group-stage tournaments use groups." };
  }

  if (text(formData, "intent") === "clear") {
    const { error } = await supabase
      .from("tournaments")
      .update({ custom_groups: null })
      .eq("id", t.id);
    if (error) {
      console.error("saveCustomGroups clear failed:", error.code, error.message);
      return { ok: false, message: "The automatic draw could not be restored." };
    }
    revalidatePath(`/dashboard/tournaments/${t.id}/fixtures`);
    return { ok: true, message: "Automatic draw restored." };
  }

  const raw = text(formData, "assignment");
  let assignment: Record<string, string>;
  try {
    const parsed: unknown = JSON.parse(raw || "{}");
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("not an object");
    }
    assignment = parsed as Record<string, string>;
  } catch {
    return { ok: false, message: "The group assignment was not understood. Try again." };
  }

  const { data, error } = await supabase
    .from("entries")
    .select("id")
    .eq("tournament_id", t.id)
    .eq("status", "approved")
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) return { ok: false, message: "The entries could not be loaded." };
  const ids = ((data ?? []) as { id: string }[]).map((r) => r.id);
  if (ids.length < 2) {
    return { ok: false, message: "At least 2 approved entries are needed." };
  }

  const missing = ids.filter((id) => !assignment[id]);
  if (missing.length > 0) {
    return {
      ok: false,
      message: `Every approved entry needs a group — ${missing.length} ${
        missing.length > 1 ? "are" : "is"
      } still unassigned.`,
    };
  }
  const badLetter = Object.values(assignment).find((v) => !/^[A-H]$/.test(v));
  if (badLetter !== undefined) {
    return { ok: false, message: "Groups must be letters A to H." };
  }
  const counts = new Map<string, number>();
  for (const id of ids) {
    const g = assignment[id];
    counts.set(g, (counts.get(g) ?? 0) + 1);
  }
  if (counts.size < 2) {
    return { ok: false, message: "Use at least 2 groups." };
  }
  const small = [...counts.entries()].filter(([, n]) => n < 2);
  if (small.length > 0) {
    return {
      ok: false,
      message: `Each group needs at least 2 teams — too small: ${small
        .map(([g, n]) => `Group ${g} (${n})`)
        .join(", ")}.`,
    };
  }

  const clean: Record<string, string> = {};
  for (const id of ids) clean[id] = assignment[id];

  const { error: saveError } = await supabase
    .from("tournaments")
    .update({ custom_groups: clean })
    .eq("id", t.id);
  if (saveError) {
    console.error("saveCustomGroups failed:", saveError.code, saveError.message);
    return { ok: false, message: "The groups could not be saved. Try again." };
  }
  revalidatePath(`/dashboard/tournaments/${t.id}/fixtures`);
  return { ok: true, message: "Groups saved — the preview below uses them." };
}

// Adds one hand-made match (home vs away) with a free-text round label.
export async function addCustomMatch(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const tournamentId = text(formData, "tournamentId");
  const home = text(formData, "home");
  const away = text(formData, "away");
  const label = text(formData, "label");
  const group = text(formData, "group");
  if (
    !UUID_PATTERN.test(tournamentId) ||
    !UUID_PATTERN.test(home) ||
    !UUID_PATTERN.test(away)
  ) {
    return { ok: false, message: "Invalid request." };
  }
  if (home === away) {
    return { ok: false, message: "Pick two different teams." };
  }
  if (group !== "" && !/^[A-H]$/.test(group)) {
    return { ok: false, message: "Group must be a letter A to H (or none)." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const t = await getOwnTournament(supabase, tournamentId);
  if (!t) return { ok: false, message: "Tournament not found." };

  const { error } = await supabase.rpc("add_custom_match", {
    p_tournament: t.id,
    p_home: home,
    p_away: away,
    p_label: label,
    p_group: group === "" ? null : group,
  });
  if (error) {
    console.error("addCustomMatch rpc failed:", error.code, error.message);
    if (error.code === "P0001") return { ok: false, message: error.message };
    return {
      ok: false,
      message: `The match could not be added: ${error.message}`.slice(0, 320),
    };
  }
  revalidatePath(`/dashboard/tournaments/${t.id}/fixtures`);
  revalidatePath(`/dashboard/tournaments/${t.id}/standings`);
  return { ok: true, message: "Match added." };
}
