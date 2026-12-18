"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  validateRegistration,
  type RegistrationErrors,
} from "@/lib/registration";

export type RegistrationFormState = {
  ok: boolean;
  message: string;
  errors: RegistrationErrors;
};

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

// ---------------------------------------------------------------------------
// Best-effort anti-abuse throttle on top of the database-side limits
// (one per person per tournament + per-user hourly cap inside register_online).
// Per-process and in-memory: a shared store can replace it without touching
// the callers.
// ---------------------------------------------------------------------------
const HITS = new Map<string, number[]>();
const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 10;

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const arr = (HITS.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  const limited = arr.length >= MAX_PER_WINDOW;
  if (!limited) arr.push(now);
  HITS.set(ip, arr);
  return limited;
}

export async function submitRegistration(
  _previous: RegistrationFormState,
  formData: FormData
): Promise<RegistrationFormState> {
  const slug = text(formData, "slug");
  const tournamentId = text(formData, "tournamentId");
  const participantType = text(formData, "participantType");

  const values = {
    teamName: text(formData, "teamName"),
    managerName: text(formData, "managerName"),
    managerPhone: text(formData, "managerPhone"),
    p1Name: text(formData, "p1Name"),
    p1Phone: text(formData, "p1Phone"),
    p2Name: text(formData, "p2Name"),
    p2Phone: text(formData, "p2Phone"),
  };

  // The server re-checks everything the browser checked.
  const errors = validateRegistration(participantType, values);
  if (Object.keys(errors).length > 0) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      errors,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/t/${encodeURIComponent(slug)}/register`);

  // The tournament must still be published and open — the RPC decides the
  // final state (window, capacity → waitlist, duplicates, rate limits).
  const { data: t } = await supabase
    .from("tournaments")
    .select("id, participant_type")
    .eq("id", tournamentId)
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (!t) {
    return { ok: false, message: "Registration is not available.", errors: {} };
  }
  // The tournament's participant type wins over anything the form sent.
  const kind = t.participant_type;

  const h = await headers();
  const ip =
    (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (rateLimited(ip)) {
    return {
      ok: false,
      message: "Too many attempts from this device. Please wait a few minutes and try again.",
      errors: {},
    };
  }

  const { data, error } = await supabase.rpc("register_online", {
    p_tournament: tournamentId,
    p_team_name: kind === "team" ? values.teamName : null,
    p_manager_name: kind === "team" ? values.managerName : null,
    p_manager_phone: kind === "team" ? values.managerPhone : null,
    p_p1_name: kind === "team" ? values.p1Name || null : values.p1Name,
    p_p1_phone: kind === "team" ? values.p1Phone || null : values.p1Phone,
    p_p2_name: kind === "pair" ? values.p2Name : null,
    p_p2_phone: kind === "pair" ? values.p2Phone : null,
  });

  if (error) {
    // Only our own raised messages (P0001 / 23505) are written for
    // participants. Anything else is database plumbing: keep the detail in
    // the server logs and show clean copy — never a raw constraint error.
    console.error("register_online failed:", error.code, error.message);
    const ours = error.code === "P0001" || error.code === "23505";
    return {
      ok: false,
      message: ours
        ? error.message
        : "The registration could not be saved. Please try again.",
      errors: {},
    };
  }

  const reference =
    data && typeof data === "object" && "reference" in data
      ? String((data as { reference: unknown }).reference ?? "")
      : "";
  if (!/^KH-[A-Z0-9]{8}$/.test(reference)) {
    console.error("register_online returned an unexpected reference:", reference);
    return {
      ok: false,
      message: "The registration could not be saved. Please try again.",
      errors: {},
    };
  }

  redirect(`/t/${encodeURIComponent(slug)}/registered/${encodeURIComponent(reference)}`);
}
