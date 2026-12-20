"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getScoringContext } from "@/lib/scoringAccess";
import { UUID_PATTERN, type ActionState } from "@/lib/formState";
import { normalizeResult } from "@/lib/resultRules";
import { deriveFootball, toResultInput, type LiveEvent } from "@/lib/footballLive";

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

function refresh(tournamentId: string, matchId: string) {
  const base = `/dashboard/tournaments/${tournamentId}`;
  revalidatePath(`${base}/matches/${matchId}/live`);
  revalidatePath(`${base}/matches/${matchId}`);
  revalidatePath(`${base}/fixtures`);
  revalidatePath(`${base}/standings`);
  revalidatePath(base);
}

// Our own database messages are safe to show.
function dbMessage(code: string | undefined, message: string, fallback: string): string {
  return code === "P0001" ? message : fallback;
}

async function context(formData: FormData) {
  const tournamentId = text(formData, "tournamentId");
  const matchId = text(formData, "matchId");
  if (!UUID_PATTERN.test(tournamentId) || !UUID_PATTERN.test(matchId)) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, tournamentId, matchId };
}

export async function claimScoring(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const c = await context(formData);
  if (!c) return { ok: false, message: "Invalid request." };
  const force = text(formData, "force") === "1";

  const { data, error } = await c.supabase.rpc("claim_scoring", {
    p_match: c.matchId,
    p_force: force,
  });
  if (error) {
    return { ok: false, message: dbMessage(error.code, error.message, "Could not take control.") };
  }
  if (data !== true) {
    return {
      ok: false,
      message:
        "Another scorer is in control. If they stop for 2 minutes you can take over, or the tournament owner or manager can take over now.",
    };
  }
  refresh(c.tournamentId, c.matchId);
  return { ok: true, message: "You are in control of scoring." };
}

// Called by the console every 30 seconds while you are in control.
export async function pingScoring(matchId: string): Promise<void> {
  if (!UUID_PATTERN.test(matchId)) return;
  const supabase = await createClient();
  await supabase.rpc("ping_scoring", { p_match: matchId });
}

export async function addEvent(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const c = await context(formData);
  if (!c) return { ok: false, message: "Invalid request." };

  const kind = text(formData, "kind");
  const side = text(formData, "side");
  const player = text(formData, "player");
  const assist = text(formData, "assist");
  const off = text(formData, "other");
  const idOrNull = (v: string): string | null => (v === "" ? null : v);

  for (const id of [player, assist, off]) {
    if (id !== "" && !UUID_PATTERN.test(id)) return { ok: false, message: "Invalid player." };
  }

  let type: string;
  let payload: Record<string, unknown> = {};
  let sideValue: string | null = side;
  let minute: number | null = null;

  if (kind === "period") {
    const name = text(formData, "periodName");
    type = "period";
    payload = { name };
    sideValue = null;
  } else {
    if (side !== "home" && side !== "away") return { ok: false, message: "Choose a side." };
    const minuteText = text(formData, "minute");
    if (!/^\d{1,3}$/.test(minuteText) || Number(minuteText) > 200) {
      return { ok: false, message: "Enter the minute as a whole number." };
    }
    minute = Number(minuteText);

    if (kind === "goal") {
      const own = text(formData, "ownGoal") === "on";
      type = own ? "own_goal" : "goal";
      if (!own && text(formData, "penalty") === "on") payload = { kind: "penalty" };
    } else if (kind === "yellow") {
      type = "yellow_card";
      if (player === "") return { ok: false, message: "Choose the player for the card." };
    } else if (kind === "red") {
      type = "red_card";
      if (player === "") return { ok: false, message: "Choose the player for the card." };
    } else if (kind === "sub") {
      type = "substitution";
      if (player === "" || off === "") {
        return { ok: false, message: "Choose the player coming on and the player going off." };
      }
    } else if (kind === "kick") {
      type = "shootout_kick";
      payload = { scored: text(formData, "scored") === "yes" };
    } else {
      return { ok: false, message: "Choose what happened." };
    }
  }

  const { error } = await c.supabase.rpc("add_match_event", {
    p_match: c.matchId,
    p_type: type,
    p_side: sideValue,
    p_minute: minute,
    p_player: idOrNull(player),
    p_assist: idOrNull(assist),
    p_other: idOrNull(off),
    p_payload: payload,
  });
  if (error) {
    return { ok: false, message: dbMessage(error.code, error.message, "The event could not be saved.") };
  }
  refresh(c.tournamentId, c.matchId);
  return { ok: true, message: "Recorded." };
}

function parseIdList(v: string): string[] | null {
  try {
    const arr: unknown = JSON.parse(v === "" ? "[]" : v);
    if (!Array.isArray(arr)) return null;
    const out: string[] = [];
    for (const x of arr) {
      if (typeof x !== "string" || !UUID_PATTERN.test(x)) return null;
      out.push(x);
    }
    return out;
  } catch {
    return null;
  }
}

// Saves both sides' lineups through set_lineup (the database validates the
// players, the starter cap and the kick-off lock).
export async function saveLineups(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const c = await context(formData);
  if (!c) return { ok: false, message: "Invalid request." };

  for (const side of ["home", "away"] as const) {
    const starters = parseIdList(text(formData, `${side}Starters`));
    const bench = parseIdList(text(formData, `${side}Bench`));
    if (!starters || !bench) {
      return { ok: false, message: "The lineup could not be read. Reload the page and try again." };
    }
    if (starters.length + bench.length > 40) {
      return { ok: false, message: "That lineup is too large." };
    }
    const { error } = await c.supabase.rpc("set_lineup", {
      p_match: c.matchId,
      p_side: side,
      p_starters: starters,
      p_bench: bench,
    });
    if (error) {
      // Show the real reason (organizer's own dashboard) — the old fallback
      // hid structural errors such as a missing set_lineup function.
      return {
        ok: false,
        message: `Could not save the lineups: ${error.message}`.slice(0, 320),
      };
    }
  }
  refresh(c.tournamentId, c.matchId);
  return { ok: true, message: "Lineups saved. You can kick off now." };
}

export async function undoLastEvent(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const c = await context(formData);
  if (!c) return { ok: false, message: "Invalid request." };

  const { data: last } = await c.supabase
    .from("match_events")
    .select("id")
    .eq("match_id", c.matchId)
    .is("voided_at", null)
    .order("seq", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!last) return { ok: false, message: "There is nothing to undo." };

  const { error } = await c.supabase.rpc("void_match_event", {
    p_event: (last as { id: string }).id,
    p_reason: null,
  });
  if (error) {
    return { ok: false, message: dbMessage(error.code, error.message, "The event could not be undone.") };
  }
  refresh(c.tournamentId, c.matchId);
  return { ok: true, message: "Last event undone." };
}

// Cancel ONE specific goal (not just the last event): the event is marked
// cancelled with who/when/why and stays visible in the timeline; the score
// is recalculated from the remaining events everywhere. Organiser action —
// the database refuses anyone who is not the owner or a manager.
export async function cancelEvent(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const c = await context(formData);
  const eventId = text(formData, "eventId");
  const reason = text(formData, "reason");
  if (!c || !UUID_PATTERN.test(eventId)) return { ok: false, message: "Invalid request." };

  const { error } = await c.supabase.rpc("cancel_match_event", {
    p_event: eventId,
    p_reason: reason || null,
  });
  if (error) {
    return { ok: false, message: dbMessage(error.code, error.message, "The goal could not be cancelled.") };
  }
  refresh(c.tournamentId, c.matchId);
  return { ok: true, message: "Goal cancelled. The score has been recalculated." };
}

export async function finishLiveMatch(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const c = await context(formData);
  const intent = text(formData, "intent");
  if (!c || (intent !== "save" && intent !== "confirm")) {
    return { ok: false, message: "Invalid request." };
  }

  // The console is open to assigned scorekeepers too, so finishing must use
  // the same scoring access model (workspace organizer OR tournament/match
  // scorekeeper) — not workspace membership alone.
  const ctx = await getScoringContext(c.supabase, c.tournamentId, c.matchId);
  if (!ctx) {
    return { ok: false, message: "You are not assigned to score this match." };
  }
  const t = ctx.tournament;
  if (t.sport !== "football") {
    return { ok: false, message: "Live scoring is available for football only." };
  }
  const { data: match } = await c.supabase
    .from("matches")
    .select("id")
    .eq("id", c.matchId)
    .eq("tournament_id", t.id)
    .maybeSingle();
  if (!match) return { ok: false, message: "Match not found." };

  const { data: rows, error } = await c.supabase
    .from("match_events")
    .select("id, seq, type, side, minute, payload, created_at")
    .eq("match_id", c.matchId)
    .is("voided_at", null)
    .order("seq", { ascending: true });
  if (error) return { ok: false, message: "The events could not be loaded." };

  const events: LiveEvent[] = (
    (rows ?? []) as unknown as {
      id: string;
      seq: number;
      type: string;
      side: "home" | "away" | null;
      minute: number | null;
      payload: Record<string, unknown>;
      created_at: string;
    }[]
  ).map((r) => ({
    id: r.id,
    seq: r.seq,
    type: r.type,
    side: r.side,
    minute: r.minute,
    player: null,
    shirt: null,
    assist: null,
    other: null,
    payload: r.payload ?? {},
    createdAt: r.created_at,
    voidedAt: null,
    voidReason: null,
  }));

  // The score comes from the recorded events, calculated here on the server.
  const isKnockout = t.format === "single_elimination";
  const built = toResultInput(deriveFootball(events), isKnockout);
  if (!built.ok) return { ok: false, message: built.message };
  const normalized = normalizeResult("football", isKnockout, built.input);
  if (!normalized.ok) {
    return { ok: false, message: Object.values(normalized.errors)[0] ?? "The result is not valid." };
  }
  const v = normalized.value;

  const { error: rpcError } = await c.supabase.rpc("submit_result", {
    p_match: c.matchId,
    p_outcome: v.outcome,
    p_decided_by: v.decidedBy,
    p_home_score: v.homeScore,
    p_away_score: v.awayScore,
    p_details: { ...v.details, live: true },
    p_notes: null,
    p_confirm: intent === "confirm",
  });
  if (rpcError) {
    return {
      ok: false,
      message: dbMessage(rpcError.code, rpcError.message, "The result could not be saved."),
    };
  }
  refresh(c.tournamentId, c.matchId);
  return {
    ok: true,
    message:
      intent === "confirm" ? "Match finished and result confirmed." : "Match finished. The result is waiting for confirmation.",
  };
}

export async function chooseManOfMatch(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const c = await context(formData);
  if (!c) return { ok: false, message: "Invalid request." };
  const playerId = text(formData, "playerId");
  if (playerId !== "" && !UUID_PATTERN.test(playerId)) {
    return { ok: false, message: "Invalid player." };
  }
  const { error } = await c.supabase.rpc("set_man_of_match", {
    p_match: c.matchId,
    p_player: playerId === "" ? null : playerId,
  });
  if (error) {
    return { ok: false, message: dbMessage(error.code, error.message, "Could not save the man of the match.") };
  }
  refresh(c.tournamentId, c.matchId);
  return { ok: true, message: playerId === "" ? "Man of the match cleared." : "Man of the match saved." };
}
