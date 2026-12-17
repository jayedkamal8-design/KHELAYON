"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin";
import type { ActionState } from "@/lib/formState";

// Our own database messages (RAISE EXCEPTION) are safe to show.
function dbMessage(code: string | undefined, message: string, fallback: string): string {
  return code === "P0001" ? message : fallback;
}

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

function refreshAdmin() {
  revalidatePath("/admin");
  revalidatePath("/admin/users");
  revalidatePath("/admin/tournaments");
  revalidatePath("/admin/pricing");
  revalidatePath("/admin/activity");
  revalidatePath("/pricing");
}

// Every action below re-checks admin membership on the server (defense in
// depth — the RPCs enforce it in the database as well).
async function adminClient() {
  await requireAdmin();
  return createClient();
}

export async function suspendUser(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const userId = text(formData, "userId");
  const reason = text(formData, "reason");
  const suspend = text(formData, "suspend") === "1";
  if (!userId) return { ok: false, message: "Invalid request." };

  try {
    const supabase = await adminClient();
    const { error } = await supabase.rpc("admin_set_user_suspended", {
      p_user: userId,
      p_suspended: suspend,
      p_reason: reason,
    });
    if (error) return { ok: false, message: dbMessage(error.code, error.message, "The account could not be updated.") };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "The account could not be updated." };
  }

  refreshAdmin();
  return { ok: true, message: suspend ? "Account suspended." : "Account restored." };
}

export async function grantSubscription(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const userId = text(formData, "userId");
  const plan = text(formData, "plan");
  const daysText = text(formData, "days");
  const reason = text(formData, "reason");
  const days = daysText === "" ? null : Number.parseInt(daysText, 10);
  if (!userId || !plan || (days !== null && (!Number.isFinite(days) || days < 1))) {
    return { ok: false, message: "Invalid request." };
  }

  try {
    const supabase = await adminClient();
    const { error } = await supabase.rpc("admin_grant_subscription", {
      p_user: userId,
      p_plan: plan,
      p_days: days,
      p_reason: reason,
    });
    if (error) return { ok: false, message: dbMessage(error.code, error.message, "The subscription could not be granted.") };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "The subscription could not be granted." };
  }

  refreshAdmin();
  return { ok: true, message: "Subscription granted." };
}

export async function revokeSubscription(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const userId = text(formData, "userId");
  const reason = text(formData, "reason");
  if (!userId) return { ok: false, message: "Invalid request." };

  try {
    const supabase = await adminClient();
    const { error } = await supabase.rpc("admin_revoke_subscription", {
      p_user: userId,
      p_reason: reason,
    });
    if (error) return { ok: false, message: dbMessage(error.code, error.message, "The subscription could not be revoked.") };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "The subscription could not be revoked." };
  }

  refreshAdmin();
  return { ok: true, message: "Subscription revoked. The account is back on its free plan." };
}

export async function updatePlan(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const code = text(formData, "code");
  const priceMonthly = Number.parseFloat(text(formData, "priceMonthly"));
  const priceYearly = Number.parseFloat(text(formData, "priceYearly"));
  const limitsRaw = text(formData, "limits");
  const featuresRaw = text(formData, "features");
  const isActive = text(formData, "isActive") === "1";
  if (!code || !Number.isFinite(priceMonthly) || !Number.isFinite(priceYearly)) {
    return { ok: false, message: "Invalid request." };
  }

  let limits: unknown;
  let features: unknown;
  try {
    limits = JSON.parse(limitsRaw || "{}");
    features = JSON.parse(featuresRaw || "{}");
  } catch {
    return { ok: false, message: "Limits and features must be valid JSON objects." };
  }

  try {
    const supabase = await adminClient();
    const { error } = await supabase.rpc("admin_update_plan", {
      p_code: code,
      p_price_monthly: priceMonthly,
      p_price_yearly: priceYearly,
      p_limits: limits,
      p_features: features,
      p_is_active: isActive,
    });
    if (error) return { ok: false, message: dbMessage(error.code, error.message, "The plan could not be updated.") };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "The plan could not be updated." };
  }

  refreshAdmin();
  return { ok: true, message: "Plan updated." };
}

export async function updatePromo(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const isActive = text(formData, "isActive") === "1";
  const isPaused = text(formData, "isPaused") === "1";
  const startsAt = text(formData, "startsAt");
  const endsAt = text(formData, "endsAt");

  try {
    const supabase = await adminClient();
    const { error } = await supabase.rpc("admin_promo_update", {
      p_is_active: isActive,
      p_is_paused: isPaused,
      p_starts_at: startsAt ? new Date(startsAt).toISOString() : null,
      p_ends_at: endsAt ? new Date(endsAt).toISOString() : null,
    });
    if (error) return { ok: false, message: dbMessage(error.code, error.message, "The promotion could not be updated.") };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "The promotion could not be updated." };
  }

  refreshAdmin();
  return { ok: true, message: "Promotion updated." };
}

export async function setTournamentState(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const tournamentId = text(formData, "tournamentId");
  const state = text(formData, "state");
  const reason = text(formData, "reason");
  if (!tournamentId || !["archived", "suspended", "restored"].includes(state)) {
    return { ok: false, message: "Invalid request." };
  }

  try {
    const supabase = await adminClient();
    const { error } = await supabase.rpc("admin_set_tournament_state", {
      p_tournament: tournamentId,
      p_state: state,
      p_reason: reason,
    });
    if (error) return { ok: false, message: dbMessage(error.code, error.message, "The tournament could not be updated.") };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "The tournament could not be updated." };
  }

  refreshAdmin();
  revalidatePath("/explore");
  return { ok: true, message: "Tournament updated." };
}

// Permanent deletion from the admin area — same safeguards as the organizer
// flow (payment records block deletion; audit keeps the counts).
export async function deleteTournamentAdmin(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const tournamentId = text(formData, "tournamentId");
  const nameConfirm = text(formData, "nameConfirm");
  const reason = text(formData, "reason");
  if (!tournamentId || nameConfirm === "") {
    return { ok: false, message: "Type the tournament name to confirm deletion." };
  }

  try {
    const supabase = await adminClient();
    const { data: t } = await supabase
      .from("tournaments")
      .select("name")
      .eq("id", tournamentId)
      .maybeSingle();
    if (!t) return { ok: false, message: "Tournament not found." };

    const typed = nameConfirm.trim().replace(/\s+/g, " ");
    const actual = (t.name as string).trim().replace(/\s+/g, " ");
    if (typed.toLowerCase() !== actual.toLowerCase()) {
      return { ok: false, message: `The name does not match. Type "${actual}" exactly to confirm.` };
    }

    const { error } = await supabase.rpc("delete_tournament", {
      p_tournament: tournamentId,
      p_reason: reason ? `admin: ${reason}` : "admin deletion",
    });
    if (error) return { ok: false, message: dbMessage(error.code, error.message, "The tournament could not be deleted.") };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "The tournament could not be deleted." };
  }

  refreshAdmin();
  revalidatePath("/explore");
  return { ok: true, message: "Tournament deleted." };
}
