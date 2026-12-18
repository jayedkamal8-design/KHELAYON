/**
 * Invitation status derivation — one precedence everywhere (matches the SQL
 * functions): revoked beats accepted beats expired beats pending.
 */

export type InviteRow = {
  accepted_at?: string | null;
  revoked_at?: string | null;
  expires_at: string;
};

export type InviteStatus = "pending" | "accepted" | "expired" | "revoked";

export function invitationStatus(row: InviteRow, now: Date = new Date()): InviteStatus {
  if (row.revoked_at) return "revoked";
  if (row.accepted_at) return "accepted";
  if (new Date(row.expires_at).getTime() <= now.getTime()) return "expired";
  return "pending";
}

export const INVITE_STATUS_LABELS: Record<InviteStatus, string> = {
  pending: "Pending",
  accepted: "Accepted",
  expired: "Expired",
  revoked: "Revoked",
};
