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

  const { data, error } = await supabase
    .from("tournaments")
    .update({
      name: values.name,
      description: values.description || null,
      start_date: values.startDate || null,
      end_date: values.endDate || null,
      registration_deadline: values.registrationDeadline || null,
      entry_fee: values.entryFee === "" ? null : Number(values.entryFee),
      entry_fee_notes: values.entryFeeNotes || null,
      venue_notes: values.venueNotes || null,
    })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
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
