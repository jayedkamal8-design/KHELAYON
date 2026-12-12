"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN } from "@/lib/formState";
import {
  validateEntry,
  type EntryFormState,
  type EntryFormValues,
} from "@/lib/entryValidation";

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

const nz = (s: string): string | null => (s === "" ? null : s);

export async function addEntry(
  _previous: EntryFormState,
  formData: FormData
): Promise<EntryFormState> {
  const tournamentId = text(formData, "tournamentId");
  if (!UUID_PATTERN.test(tournamentId)) {
    return { errors: {}, message: "Tournament not found." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const t = await getOwnTournament(supabase, tournamentId);
  if (!t) return { errors: {}, message: "Tournament not found." };

  const values: EntryFormValues = {
    status: text(formData, "status"),
    notes: text(formData, "notes"),
    teamName: text(formData, "teamName"),
    managerName: text(formData, "managerName"),
    managerPhone: text(formData, "managerPhone"),
    p1Name: text(formData, "p1Name"),
    p1Phone: text(formData, "p1Phone"),
    p2Name: text(formData, "p2Name"),
    p2Phone: text(formData, "p2Phone"),
  };

  // The tournament decides what kind of entry this is, not the browser.
  const errors = validateEntry(t.participant_type, values);
  if (Object.keys(errors).length > 0) {
    return { errors, message: "Please fix the highlighted fields." };
  }

  const { data, error } = await supabase.rpc("add_entry", {
    p_tournament: t.id,
    p_status: values.status,
    p_notes: nz(values.notes),
    p_team_name: nz(values.teamName),
    p_manager_name: nz(values.managerName),
    p_manager_phone: nz(values.managerPhone),
    p_p1_name: nz(values.p1Name),
    p_p1_phone: nz(values.p1Phone),
    p_p2_name: nz(values.p2Name),
    p_p2_phone: nz(values.p2Phone),
  });

  if (error) {
    // 23505 = our own "already entered" messages from the database.
    if (error.code === "23505") return { errors: {}, message: error.message };
    return {
      errors: {},
      message:
        "The entry could not be added. You may not have permission to manage registrations for this tournament.",
    };
  }

  redirect(`/dashboard/tournaments/${t.id}/entries/${String(data)}`);
}
