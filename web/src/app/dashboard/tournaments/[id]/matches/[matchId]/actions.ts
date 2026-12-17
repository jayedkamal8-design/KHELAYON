"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN, type ActionState } from "@/lib/formState";
import {
  normalizeResult,
  type ResultFormState,
  type ResultInput,
} from "@/lib/resultRules";

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

function refresh(tournamentId: string, matchId: string) {
  revalidatePath(`/dashboard/tournaments/${tournamentId}/matches/${matchId}`);
  revalidatePath(`/dashboard/tournaments/${tournamentId}/fixtures`);
  revalidatePath(`/dashboard/tournaments/${tournamentId}/standings`);
  revalidatePath(`/dashboard/tournaments/${tournamentId}`);
}

// Our own database messages (raised with RAISE EXCEPTION) are safe to show.
function dbMessage(code: string | undefined, message: string, fallback: string): string {
  return code === "P0001" ? message : fallback;
}

export async function submitResult(
  _previous: ResultFormState,
  formData: FormData
): Promise<ResultFormState> {
  const tournamentId = text(formData, "tournamentId");
  const matchId = text(formData, "matchId");
  const intent = text(formData, "intent");
  if (
    !UUID_PATTERN.test(tournamentId) ||
    !UUID_PATTERN.test(matchId) ||
    (intent !== "save" && intent !== "confirm")
  ) {
    return { ok: false, message: "Invalid request.", errors: {} };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const t = await getOwnTournament(supabase, tournamentId);
  if (!t) return { ok: false, message: "Tournament not found.", errors: {} };

  const { data: match } = await supabase
    .from("matches")
    .select("id")
    .eq("id", matchId)
    .eq("tournament_id", t.id)
    .maybeSingle();
  if (!match) return { ok: false, message: "Match not found.", errors: {} };

  const input: ResultInput = {
    mode: text(formData, "mode"),
    homeScore: text(formData, "homeScore"),
    awayScore: text(formData, "awayScore"),
    extraTime: text(formData, "extraTime") === "on",
    penHome: text(formData, "penHome"),
    penAway: text(formData, "penAway"),
    cricketOutcome: text(formData, "cricketOutcome"),
    homeRuns: text(formData, "homeRuns"),
    awayRuns: text(formData, "awayRuns"),
    margin: text(formData, "margin"),
    games: [1, 2, 3].map((n) => ({
      home: text(formData, `g${n}Home`),
      away: text(formData, `g${n}Away`),
    })),
    retired: text(formData, "retired") === "on",
    retiredSide: text(formData, "retiredSide"),
    walkoverWinner: text(formData, "walkoverWinner"),
    notes: text(formData, "notes"),
  };

  // The winner is worked out here from the scores. It is never typed in.
  const normalized = normalizeResult(t.sport, t.format === "single_elimination", input);
  if (!normalized.ok) {
    return { ok: false, message: "Please fix the highlighted fields.", errors: normalized.errors };
  }
  const v = normalized.value;

  const { error } = await supabase.rpc("submit_result", {
    p_match: matchId,
    p_outcome: v.outcome,
    p_decided_by: v.decidedBy,
    p_home_score: v.homeScore,
    p_away_score: v.awayScore,
    p_details: v.details,
    p_notes: v.notes,
    p_confirm: intent === "confirm",
  });
  if (error) {
    return {
      ok: false,
      message: dbMessage(error.code, error.message, "The result could not be saved."),
      errors: {},
    };
  }

  refresh(t.id, matchId);
  return {
    ok: true,
    message: intent === "confirm" ? "Result confirmed." : "Result saved and waiting for confirmation.",
    errors: {},
  };
}

// Correct a saved but not yet confirmed result in place (P0: edit result).
// One row per match is updated — never duplicated. A confirmed result must
// be reopened first (the database refuses anything else).
export async function editResult(
  _previous: ResultFormState,
  formData: FormData
): Promise<ResultFormState> {
  const tournamentId = text(formData, "tournamentId");
  const matchId = text(formData, "matchId");
  if (!UUID_PATTERN.test(tournamentId) || !UUID_PATTERN.test(matchId)) {
    return { ok: false, message: "Invalid request.", errors: {} };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const t = await getOwnTournament(supabase, tournamentId);
  if (!t) return { ok: false, message: "Tournament not found.", errors: {} };

  const { data: match } = await supabase
    .from("matches")
    .select("id")
    .eq("id", matchId)
    .eq("tournament_id", t.id)
    .maybeSingle();
  if (!match) return { ok: false, message: "Match not found.", errors: {} };

  const input: ResultInput = {
    mode: text(formData, "mode"),
    homeScore: text(formData, "homeScore"),
    awayScore: text(formData, "awayScore"),
    extraTime: text(formData, "extraTime") === "on",
    penHome: text(formData, "penHome"),
    penAway: text(formData, "penAway"),
    cricketOutcome: text(formData, "cricketOutcome"),
    homeRuns: text(formData, "homeRuns"),
    awayRuns: text(formData, "awayRuns"),
    margin: text(formData, "margin"),
    games: [1, 2, 3].map((n) => ({
      home: text(formData, `g${n}Home`),
      away: text(formData, `g${n}Away`),
    })),
    retired: text(formData, "retired") === "on",
    retiredSide: text(formData, "retiredSide"),
    walkoverWinner: text(formData, "walkoverWinner"),
    notes: text(formData, "notes"),
  };

  const normalized = normalizeResult(t.sport, t.format === "single_elimination", input);
  if (!normalized.ok) {
    return { ok: false, message: "Please fix the highlighted fields.", errors: normalized.errors };
  }
  const v = normalized.value;

  const { error } = await supabase.rpc("edit_match_result", {
    p_match: matchId,
    p_outcome: v.outcome,
    p_decided_by: v.decidedBy,
    p_home_score: v.homeScore,
    p_away_score: v.awayScore,
    p_details: v.details,
    p_notes: v.notes,
  });
  if (error) {
    return {
      ok: false,
      message: dbMessage(error.code, error.message, "The result could not be updated."),
      errors: {},
    };
  }

  refresh(t.id, matchId);
  return {
    ok: true,
    message: "Result updated. Review it and confirm when it is right.",
    errors: {},
  };
}

async function simpleAction(
  rpcName: "confirm_result" | "reject_result" | "reopen_result",
  okMessage: string,
  formData: FormData
): Promise<ActionState> {
  const tournamentId = text(formData, "tournamentId");
  const matchId = text(formData, "matchId");
  if (!UUID_PATTERN.test(tournamentId) || !UUID_PATTERN.test(matchId)) {
    return { ok: false, message: "Invalid request." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase.rpc(rpcName, { p_match: matchId });
  if (error) {
    return {
      ok: false,
      message: dbMessage(error.code, error.message, "That action could not be completed."),
    };
  }
  refresh(tournamentId, matchId);
  return { ok: true, message: okMessage };
}

export async function confirmResult(_p: ActionState, formData: FormData): Promise<ActionState> {
  return simpleAction("confirm_result", "Result confirmed.", formData);
}
export async function rejectResult(_p: ActionState, formData: FormData): Promise<ActionState> {
  return simpleAction("reject_result", "Result rejected. The match is open for a new result.", formData);
}
export async function reopenResult(_p: ActionState, formData: FormData): Promise<ActionState> {
  return simpleAction("reopen_result", "Result reopened for correction.", formData);
}

// Kick-off time for one match (Bangladesh time, sent as a local datetime).
export async function setMatchTime(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const tournamentId = text(formData, "tournamentId");
  const matchId = text(formData, "matchId");
  const when = text(formData, "when");
  if (!UUID_PATTERN.test(tournamentId) || !UUID_PATTERN.test(matchId)) {
    return { ok: false, message: "Invalid request." };
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when)) {
    return { ok: false, message: "Choose a date and time." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const t = await getOwnTournament(supabase, tournamentId);
  if (!t) return { ok: false, message: "Tournament not found." };

  const iso = new Date(`${when}:00+06:00`).toISOString();
  const { error } = await supabase.rpc("set_match_time", {
    p_match: matchId,
    p_when: iso,
  });
  if (error) {
    // Show the real reason (organizer's own dashboard) — the old fallback
    // hid the matches.created_by error in set_match_time.
    return {
      ok: false,
      message: `The kick-off time could not be set: ${error.message}`.slice(
        0,
        320
      ),
    };
  }
  refresh(tournamentId, matchId);
  return { ok: true, message: "Kick-off time saved." };
}
