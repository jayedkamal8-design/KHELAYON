"use server";

import { randomBytes, createHash } from "node:crypto";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN } from "@/lib/formState";

export type InviteActionState = {
  ok: boolean;
  message: string;
  /** The one and only time the raw link is available — shown for copying. */
  link?: string;
};

export const idleInviteActionState: InviteActionState = { ok: false, message: "" };

function newToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(token).digest("hex");
  return { token, hash };
}

async function organizerContext(formData: FormData) {
  const tournamentId = formData.get("tournamentId");
  if (typeof tournamentId !== "string" || !UUID_PATTERN.test(tournamentId)) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const t = await getOwnTournament(supabase, tournamentId);
  if (!t) return null;
  return { supabase, tournamentId };
}

async function inviteLink(token: string): Promise<string> {
  const h = await headers();
  const origin = h.get("origin") ?? (h.get("host") ? `https://${h.get("host")}` : "");
  return `${origin.replace(/\/+$/, "")}/invite/${token}`;
}

/**
 * Create a scorekeeper invitation. The raw token exists only in the returned
 * link — the database stores its SHA-256 hash. No email is sent (no email
 * service is configured); the UI offers the link for copying and never claims
 * a delivery that did not happen.
 */
export async function createInvitation(
  _previous: InviteActionState,
  formData: FormData
): Promise<InviteActionState> {
  const c = await organizerContext(formData);
  if (!c) return { ok: false, message: "You are not allowed to invite scorekeepers here." };

  const scope = formData.get("scope") === "matches" ? "matches" : "tournament";
  const email = typeof formData.get("email") === "string" ? (formData.get("email") as string).trim() : "";
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { ok: false, message: "Enter a valid email address or leave it empty." };
  }

  const matchIds = formData.getAll("matchIds").filter(
    (m): m is string => typeof m === "string" && UUID_PATTERN.test(m)
  );
  if (scope === "matches" && matchIds.length === 0) {
    return { ok: false, message: "Choose at least one match for a match-scoped invitation." };
  }

  const { token, hash } = newToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await c.supabase.rpc("create_scorekeeper_invitation", {
    p_tournament: c.tournamentId,
    p_email: email || null,
    p_scope: scope,
    p_matches: scope === "matches" ? matchIds : null,
    p_token_hash: hash,
    p_expires_at: expiresAt,
  });
  if (error) {
    return {
      ok: false,
      message:
        error.code === "P0001" ? error.message : "The invitation could not be created. Try again.",
    };
  }
  void data;

  return {
    ok: true,
    message: "Invitation created. Copy the link and share it — it works once and expires in 7 days.",
    link: await inviteLink(token),
  };
}

export async function revokeInvitation(
  _previous: InviteActionState,
  formData: FormData
): Promise<InviteActionState> {
  const c = await organizerContext(formData);
  const invitationId = formData.get("invitationId");
  if (!c || typeof invitationId !== "string" || !UUID_PATTERN.test(invitationId)) {
    return { ok: false, message: "The invitation could not be revoked." };
  }
  const { error } = await c.supabase.rpc("revoke_scorekeeper_invitation", {
    p_invitation: invitationId,
  });
  if (error) {
    return {
      ok: false,
      message:
        error.code === "P0001" ? error.message : "The invitation could not be revoked. Try again.",
    };
  }
  return { ok: true, message: "Invitation revoked." };
}

/** Resend = rotate: a fresh link; the old one stops working immediately. */
export async function resendInvitation(
  _previous: InviteActionState,
  formData: FormData
): Promise<InviteActionState> {
  const c = await organizerContext(formData);
  const invitationId = formData.get("invitationId");
  if (!c || typeof invitationId !== "string" || !UUID_PATTERN.test(invitationId)) {
    return { ok: false, message: "The invitation could not be resent." };
  }
  const { token, hash } = newToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await c.supabase.rpc("rotate_scorekeeper_invitation", {
    p_invitation: invitationId,
    p_token_hash: hash,
    p_expires_at: expiresAt,
  });
  if (error) {
    return {
      ok: false,
      message:
        error.code === "P0001" ? error.message : "The invitation could not be resent. Try again.",
    };
  }
  return {
    ok: true,
    message: "A fresh invitation link was generated. The old link no longer works.",
    link: await inviteLink(token),
  };
}
