"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  MAX_TEAM_MEMBERS,
  validateMembers,
  validateRegistration,
  type RegistrationErrors,
  type TeamMemberInput,
} from "@/lib/registration";
import { uploadImage } from "@/lib/media";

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

  // Optional team roster (JSON from the form; empty rows are dropped).
  let members: TeamMemberInput[] = [];
  const membersRaw = text(formData, "membersJson");
  if (membersRaw) {
    try {
      const parsed: unknown = JSON.parse(membersRaw);
      if (!Array.isArray(parsed)) throw new Error("not a list");
      members = parsed
        .filter((m): m is { name: string; shirt: string } => !!m && typeof m === "object")
        .map((m) => ({
          name: String((m as { name?: unknown }).name ?? "").slice(0, 200),
          shirt: String((m as { shirt?: unknown }).shirt ?? "").slice(0, 10),
        }));
    } catch {
      return { ok: false, message: "The player list could not be read.", errors: {} };
    }
    if (members.length > MAX_TEAM_MEMBERS) {
      return {
        ok: false,
        message: `A registration can add at most ${MAX_TEAM_MEMBERS} players.`,
        errors: {},
      };
    }
  }

  // Optional team logo file (validated client-side too — server is the safety net).
  const logoEntry = formData.get("teamLogo");
  const logoFile =
    logoEntry instanceof File && logoEntry.size > 0 ? logoEntry : null;
  if (logoFile) {
    if (participantType !== "team") {
      return { ok: false, message: "A team logo can only be added to a team.", errors: {} };
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(logoFile.type)) {
      return {
        ok: false,
        message: "Use a JPG, PNG or WebP image.",
        errors: { teamLogo: "Use a JPG, PNG or WebP image." },
      };
    }
    if (logoFile.size > 2 * 1024 * 1024) {
      return {
        ok: false,
        message: "Image must be 2 MB or smaller.",
        errors: { teamLogo: "Image must be 2 MB or smaller." },
      };
    }
  }

  const values = {
    teamName: text(formData, "teamName"),
    managerName: text(formData, "managerName"),
    managerPhone: text(formData, "managerPhone"),
    p1Name: text(formData, "p1Name"),
    p1Phone: text(formData, "p1Phone"),
    p2Name: text(formData, "p2Name"),
    p2Phone: text(formData, "p2Phone"),
    members,
    teamLogo: "",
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
  if (participantType === "team" && members.length > 0) {
    const memError = validateMembers(members);
    if (memError) {
      return { ok: false, message: memError, errors: { members: memError } };
    }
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

  // Upload the optional team logo first (validated + quota-checked there).
  let teamLogoUrl: string | null = null;
  if (logoFile && kind === "team") {
    const up = await uploadImage("avatars", logoFile, { prefix: "team" });
    if ("error" in up) {
      return { ok: false, message: up.error, errors: { teamLogo: up.error } };
    }
    teamLogoUrl = up.url;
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
    p_team_logo: teamLogoUrl,
    p_members:
      kind === "team" && members.length > 0
        ? members.map((m) => ({
            name: m.name.trim(),
            shirt_number: m.shirt.trim() === "" ? null : Number(m.shirt.trim()),
          }))
        : null,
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
