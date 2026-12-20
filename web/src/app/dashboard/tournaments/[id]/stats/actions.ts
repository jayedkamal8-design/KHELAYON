"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN, type ActionState } from "@/lib/formState";

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

async function bossContext(formData: FormData) {
  const tournamentId = text(formData, "tournamentId");
  if (!UUID_PATTERN.test(tournamentId)) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const t = await getOwnTournament(supabase, tournamentId);
  if (!t) return null;
  return { supabase, tournamentId };
}

function refresh(tournamentId: string) {
  revalidatePath(`/dashboard/tournaments/${tournamentId}/stats`);
  revalidatePath(`/dashboard/tournaments/${tournamentId}`);
}

// Our own database messages are safe to show.
function dbMessage(code: string | undefined, message: string, fallback: string): string {
  return code === "P0001" ? message : fallback;
}

export async function setAward(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const c = await bossContext(formData);
  if (!c) return { ok: false, message: "Invalid request." };

  const awardKey = text(formData, "awardKey");
  const playerId = text(formData, "playerId");
  const confirm = text(formData, "confirm") === "1";
  const notes = text(formData, "notes");

  if (playerId !== "" && !UUID_PATTERN.test(playerId)) {
    return { ok: false, message: "Invalid player." };
  }

  // The selection source is derived here, never typed by the client: a
  // calculated candidate is recorded as 'statistics', anyone else is an
  // explicit 'organizer' override.
  let source = "organizer";
  if (playerId !== "") {
    const { data: cands } = await c.supabase.rpc("award_candidates", {
      p_tournament: c.tournamentId,
    });
    const hit = ((cands ?? []) as unknown as { award_key: string; player_id: string }[]).some(
      (x) => x.award_key === awardKey && x.player_id === playerId
    );
    if (hit) source = "statistics";
  }

  const { error } = await c.supabase.rpc("set_tournament_award", {
    p_tournament: c.tournamentId,
    p_award_key: awardKey,
    p_player_id: playerId === "" ? null : playerId,
    p_source: source,
    p_confirm: confirm,
    p_notes: notes === "" ? null : notes,
  });
  if (error) {
    return { ok: false, message: dbMessage(error.code, error.message, "The award could not be saved.") };
  }
  refresh(c.tournamentId);
  return {
    ok: true,
    message: playerId === ""
      ? "Award cleared."
      : confirm
        ? "Award winner confirmed. It now shows on the public page."
        : "Winner saved. Confirm it to show it on the public page.",
  };
}

export async function reassignPlayer(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const c = await bossContext(formData);
  if (!c) return { ok: false, message: "Invalid request." };

  const playerId = text(formData, "playerId");
  const teamId = text(formData, "teamId");
  if (!UUID_PATTERN.test(playerId) || !UUID_PATTERN.test(teamId)) {
    return { ok: false, message: "Invalid request." };
  }

  const { error } = await c.supabase.rpc("reassign_player", {
    p_player: playerId,
    p_new_team: teamId,
  });
  if (error) {
    return {
      ok: false,
      message:
        error.code === "23505"
          ? "Another active player in that team already has that shirt number."
          : dbMessage(error.code, error.message, "The player could not be moved."),
    };
  }
  refresh(c.tournamentId);
  return { ok: true, message: "Player moved. Statistics now count for the new team." };
}
