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

  const matches = generateFixtures(t.format, ids, {
    seedMode: mode as SeedMode,
    seed,
    doubleRoundRobin: text(formData, "double") === "1" && t.format === "round_robin",
  });
  if (matches.length === 0) {
    return { ok: false, message: "No fixtures could be generated." };
  }

  const { error: rpcError } = await supabase.rpc("create_fixtures", {
    p_tournament: t.id,
    p_matches: toDatabaseJson(matches),
  });

  if (rpcError) {
    if (rpcError.code === "23505") {
      return {
        ok: false,
        message: "Fixtures already exist for this tournament. Nothing was changed.",
      };
    }
    return {
      ok: false,
      message:
        "The fixtures could not be saved. You may not have permission to create fixtures.",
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
