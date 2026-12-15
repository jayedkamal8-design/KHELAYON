"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN } from "@/lib/formState";
import { ENTRY_SELECT, INITIAL_STATUSES, type EntryRow } from "@/lib/entryMeta";
import {
  MAX_PASTE_ROWS,
  entryBulkKey,
  markDuplicateRows,
  parseBulkPaste,
} from "@/lib/bulkEntry";

export type BulkState = { ok: boolean; message: string };

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

const nz = (s: string): string | null => (s === "" ? null : s);

// Adds many entries at once from a block pasted out of Excel or Google Sheets.
// Validates everything first (nothing is created if any row is wrong), then
// creates the entries one by one through the same add_entry function.
export async function bulkAddEntries(
  _previous: BulkState,
  formData: FormData
): Promise<BulkState> {
  const tournamentId = text(formData, "tournamentId");
  if (!UUID_PATTERN.test(tournamentId)) {
    return { ok: false, message: "Tournament not found." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const t = await getOwnTournament(supabase, tournamentId);
  if (!t) return { ok: false, message: "Tournament not found." };

  const status = text(formData, "status");
  if (!INITIAL_STATUSES.includes(status as (typeof INITIAL_STATUSES)[number])) {
    return { ok: false, message: "Choose a status for the new entries." };
  }

  const raw = text(formData, "paste");
  const rows = parseBulkPaste(raw, t.participant_type, status);
  if (rows.length === 0) {
    return { ok: false, message: "Paste at least one row." };
  }
  if (rows.length > MAX_PASTE_ROWS) {
    return {
      ok: false,
      message: `That is ${rows.length} rows. The limit is ${MAX_PASTE_ROWS} per paste — split the list.`,
    };
  }

  const { data: existing, error: exError } = await supabase
    .from("entries")
    .select(ENTRY_SELECT)
    .eq("tournament_id", t.id);
  if (exError) {
    return { ok: false, message: "Could not check the existing entries. Try again." };
  }
  const existingKeys = (existing ?? [])
    .map((e) => entryBulkKey(e as unknown as EntryRow))
    .filter((k): k is string => k !== null);
  markDuplicateRows(rows, t.participant_type, existingKeys);

  const bad = rows.filter((r) => r.errors.length > 0);
  if (bad.length > 0) {
    const shown = bad
      .slice(0, 5)
      .map((r) => `Line ${r.line}: ${r.errors.join(" ")}`)
      .join(" · ");
    return {
      ok: false,
      message: `${bad.length} row${bad.length > 1 ? "s" : ""} need fixing — ${shown}${
        bad.length > 5 ? " …" : ""
      }`,
    };
  }

  let added = 0;
  for (const row of rows) {
    const v = row.values;
    const { error } = await supabase.rpc("add_entry", {
      p_tournament: t.id,
      p_status: v.status,
      p_notes: null,
      p_team_name: nz(v.teamName),
      p_manager_name: nz(v.managerName),
      p_manager_phone: nz(v.managerPhone),
      p_p1_name: nz(v.p1Name),
      p_p1_phone: nz(v.p1Phone),
      p_p2_name: nz(v.p2Name),
      p_p2_phone: nz(v.p2Phone),
    });
    if (error) {
      const reason =
        error.code === "23505"
          ? error.message
          : "The entry could not be added. You may not have permission to manage registrations.";
      return {
        ok: false,
        message: `Added ${added} of ${rows.length}. Stopped at line ${row.line}: ${reason}`,
      };
    }
    added++;
  }

  redirect(`/dashboard/tournaments/${t.id}/entries`);
}
