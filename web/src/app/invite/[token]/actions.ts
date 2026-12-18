"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { UUID_PATTERN } from "@/lib/formState";

export type InviteState = { ok: boolean; message: string };

export const idleInviteState: InviteState = { ok: false, message: "" };

function matchPath(tournamentId: string, matchId: string): string {
  return `/dashboard/tournaments/${tournamentId}/matches/${matchId}/live`;
}

/**
 * Accept an invitation as the signed-in user. The database call is atomic and
 * single-use: only a pending, unrevoked, unexpired invitation can be claimed.
 */
export async function acceptInvite(
  _previous: InviteState,
  formData: FormData
): Promise<InviteState> {
  const token = formData.get("token");
  if (typeof token !== "string" || token.length < 20 || token.length > 120) {
    return { ok: false, message: "This invitation link is not valid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/invite/${encodeURIComponent(token)}`);

  const { data, error } = await supabase.rpc("accept_scorekeeper_invitation", {
    p_token: token,
  });
  if (error || !data || data.ok !== true) {
    const status = (data as { status?: string } | null)?.status;
    const message =
      status === "expired"
        ? "This invitation has expired. Ask the organizer to send a new link."
        : status === "revoked"
          ? "This invitation was revoked by the organizer."
          : status === "accepted"
            ? "This invitation has already been accepted."
            : "This invitation link is not valid.";
    return { ok: false, message };
  }

  const scope = (data as { scope?: string }).scope;
  const tournamentId = (data as { tournament_id?: string }).tournament_id ?? "";
  const matchIds = ((data as { match_ids?: string[] }).match_ids ?? []).filter(
    (m) => typeof m === "string" && UUID_PATTERN.test(m)
  );

  // Land the scorekeeper straight in their scoring interface.
  if (scope === "matches" && matchIds.length > 0) {
    redirect(matchPath(tournamentId, matchIds[0]));
  }
  redirect("/dashboard/matches");
}
