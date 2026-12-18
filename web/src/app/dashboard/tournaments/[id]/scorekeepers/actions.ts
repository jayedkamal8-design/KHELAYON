"use server";

import { randomBytes, createHash } from "node:crypto";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN } from "@/lib/formState";
import { sendEmail } from "@/lib/brevo";
import {
  invitationEmailHtml,
  invitationEmailSubject,
  invitationEmailText,
} from "@/lib/invitationEmail";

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
  return { supabase, tournament: t, tournamentId, user };
}

async function inviteLink(token: string): Promise<string> {
  const h = await headers();
  const origin = h.get("origin") ?? (h.get("host") ? `https://${h.get("host")}` : "");
  return `${origin.replace(/\/+$/, "")}/invite/${token}`;
}

async function matchSummaries(supabase: Awaited<ReturnType<typeof createClient>>, matchIds: string[]): Promise<string[]> {
  if (matchIds.length === 0) return [];
  const { data } = await supabase
    .from("matches")
    .select("id, label, match_no")
    .in("id", matchIds);
  return (data ?? [])
    .map((m) => (m as { label: string | null; match_no: number | null }).label
      ?? `Match ${(m as { match_no: number | null }).match_no ?? ""}`.trim())
    .sort();
}

/**
 * Deliver the invitation by email through Brevo and report exactly what
 * happened. Returns the message and whether a confirmed send happened — the
 * caller must keep showing the copyable link either way.
 */
async function deliverInvitationEmail(args: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  invitationId: string;
  email: string;
  tournamentName: string;
  sport: string | null;
  inviterName: string | null;
  scope: "tournament" | "matches";
  matchSummaries: string[];
  inviteUrl: string;
  expiresAt: string;
}): Promise<{ message: string; sent: boolean }> {
  const result = await sendEmail({
    to: { email: args.email },
    subject: invitationEmailSubject(args),
    html: invitationEmailHtml(args),
    text: invitationEmailText(args),
  });

  if (!result.ok) {
    return {
      sent: false,
      message: result.configured
        ? `The invitation was created, but the email could not be sent: ${result.reason}. Copy the link below and share it directly.`
        : `The invitation was created, but no email service is configured on this server (${result.reason}). Copy the link below and share it directly.`,
    };
  }

  // Record confirmed delivery so the list can say "Emailed" truthfully.
  const { error } = await args.supabase.rpc("mark_scorekeeper_invitation_emailed", {
    p_invitation: args.invitationId,
  });
  if (error) {
    return {
      sent: true,
      message: `The invitation was emailed to ${args.email}, but recording the delivery failed. The link below also works.`,
    };
  }
  return {
    sent: true,
    message: `Invitation emailed to ${args.email}. The link below also works — it can be used once and expires in 7 days.`,
  };
}

/**
 * Create a scorekeeper invitation. The raw token exists only in the returned
 * link — the database stores its SHA-256 hash. When an email address is given
 * and Brevo is configured, the link is emailed; "sent" is only ever claimed
 * after Brevo accepted the message. The copyable link is always shown.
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

  const link = await inviteLink(token);

  if (!email) {
    return {
      ok: true,
      message: "Invitation created. Copy the link and share it — it works once and expires in 7 days.",
      link,
    };
  }

  const delivery = await deliverInvitationEmail({
    supabase: c.supabase,
    invitationId: String(data ?? ""),
    email,
    tournamentName: c.tournament.name,
    sport: c.tournament.sport ?? null,
    inviterName: c.user.user_metadata?.full_name ?? null,
    scope,
    matchSummaries: await matchSummaries(c.supabase, matchIds),
    inviteUrl: link,
    expiresAt,
  });
  return { ok: delivery.sent, message: delivery.message, link };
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

  // The stored email (display-only) tells us where to deliver the fresh link.
  const { data: row } = await c.supabase
    .from("scorekeeper_invitations")
    .select("email, scope")
    .eq("id", invitationId)
    .maybeSingle();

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

  const link = await inviteLink(token);
  const email = ((row as { email?: string | null } | null)?.email ?? "").trim();

  if (!email) {
    return {
      ok: true,
      message: "A fresh invitation link was generated. The old link no longer works.",
      link,
    };
  }

  const delivery = await deliverInvitationEmail({
    supabase: c.supabase,
    invitationId,
    email,
    tournamentName: c.tournament.name,
    sport: c.tournament.sport ?? null,
    inviterName: c.user.user_metadata?.full_name ?? null,
    scope: ((row as { scope?: string } | null)?.scope === "matches" ? "matches" : "tournament"),
    matchSummaries: [],
    inviteUrl: link,
    expiresAt,
  });
  return {
    ok: delivery.sent,
    message: `A fresh invitation link was generated; the old link no longer works. ${delivery.message}`,
    link,
  };
}
