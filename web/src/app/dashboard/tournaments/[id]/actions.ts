"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { TOURNAMENT_COLUMNS, type Tournament } from "@/lib/tournamentMeta";
import {
  validate,
  type CreateState,
  type FormValues,
} from "@/lib/tournamentValidation";
import { UUID_PATTERN, type ActionState } from "@/lib/formState";

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

// Sport, format and participant type are fixed after creation (they will
// drive fixtures later), so they are read from the saved tournament here and
// never from the browser.
export async function updateTournament(
  _previous: CreateState,
  formData: FormData
): Promise<CreateState> {
  const id = text(formData, "id");
  if (!UUID_PATTERN.test(id)) {
    return { errors: {}, message: "Tournament not found." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: row } = await supabase
    .from("tournaments")
    .select(TOURNAMENT_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (!row) return { errors: {}, message: "Tournament not found." };
  const current = row as unknown as Tournament;

  const values: FormValues = {
    name: text(formData, "name"),
    sport: current.sport,
    description: text(formData, "description"),
    format: current.format,
    participantType: current.participant_type,
    startDate: text(formData, "startDate"),
    endDate: text(formData, "endDate"),
    registrationDeadline: text(formData, "registrationDeadline"),
    entryFee: text(formData, "entryFee"),
    entryFeeNotes: text(formData, "entryFeeNotes"),
    venueNotes: text(formData, "venueNotes"),
  };

  const errors = validate(values, "all");
  if (Object.keys(errors).length > 0) {
    return { errors, message: "Please fix the highlighted fields." };
  }

  // Match settings (football edit form only; other sports do not send them).
  const patch: Record<string, unknown> = {
    name: values.name,
    description: values.description || null,
    start_date: values.startDate || null,
    end_date: values.endDate || null,
    registration_deadline: values.registrationDeadline || null,
    entry_fee: values.entryFee === "" ? null : Number(values.entryFee),
    entry_fee_notes: values.entryFeeNotes || null,
    venue_notes: values.venueNotes || null,
  };
  const matchMinutes = text(formData, "matchMinutes");
  const extraTimeMinutes = text(formData, "extraTimeMinutes");
  const playersPerSide = text(formData, "playersPerSide");
  if (matchMinutes !== "" || extraTimeMinutes !== "" || playersPerSide !== "") {
    const m = Number(matchMinutes);
    const x = Number(extraTimeMinutes);
    const p = Number(playersPerSide);
    if (!Number.isInteger(m) || m < 2 || m > 240 || m % 2 !== 0) {
      return {
        errors: {},
        message: "Match length must be an even number of minutes between 2 and 240 (two equal halves).",
      };
    }
    if (!Number.isInteger(x) || x < 0 || x > 120 || x % 2 !== 0) {
      return {
        errors: {},
        message: "Extra time must be 0 (none) or an even number of minutes between 2 and 120.",
      };
    }
    if (!Number.isInteger(p) || p < 3) {
      return { errors: {}, message: "Players per side must be at least 3." };
    }
    patch.match_minutes = m;
    patch.extra_time_minutes = x;
    patch.players_per_side = p;
  }

  // Group settings (group-stage tournaments only).
  if (current.format === "groups") {
    const gc = Number(text(formData, "groupCount"));
    const q = Number(text(formData, "qualifyPerGroup"));
    if (!Number.isInteger(gc) || gc < 2 || gc > 8) {
      return { errors: {}, message: "The number of groups must be 2 to 8." };
    }
    if (q !== 1 && q !== 2) {
      return {
        errors: {},
        message: "Qualifiers per group must be 1 (winners only) or 2 (top two).",
      };
    }
    patch.group_count = gc;
    patch.qualify_per_group = q;
  }

  const { data, error } = await supabase
    .from("tournaments")
    .update(patch)
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    const reason = error?.message ?? "";
    // Leave the real reason in the server logs (Vercel) for debugging.
    console.error(
      "updateTournament failed:",
      error?.code ?? "no-row",
      reason || "update returned no row (RLS blocked it or wrong id)"
    );
    if (reason.includes("Match settings cannot be changed after a match has started")) {
      return {
        errors: {},
        message:
          "Match settings cannot be changed anymore: a match in this tournament has already started.",
      };
    }
    return {
      errors: {},
      message:
        "Your changes could not be saved. You may not have permission to edit this tournament.",
    };
  }

  redirect(`/dashboard/tournaments/${id}`);
}

export async function setTournamentStatus(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const id = text(formData, "id");
  const status = text(formData, "status");
  if (!UUID_PATTERN.test(id) || (status !== "draft" && status !== "published")) {
    return { ok: false, message: "Invalid request." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("tournaments")
    .update({ status })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return {
      ok: false,
      message: "The status could not be changed. You may not have permission.",
    };
  }

  revalidatePath(`/dashboard/tournaments/${id}`);
  return {
    ok: true,
    message: status === "published" ? "Published." : "Unpublished.",
  };
}
