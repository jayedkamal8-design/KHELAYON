import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN } from "@/lib/formState";
import { SAVED_MATCH_COLUMNS, savedMatchTitle } from "@/lib/fixtureDisplay";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { ScorekeeperPanel } from "./ScorekeeperPanel";

export const metadata = {
  title: "Scorekeepers — KHELAYON",
  robots: { index: false, follow: false },
};

export default async function ScorekeepersPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const supabase = await createClient();
  const t = await getOwnTournament(supabase, id);
  if (!t) notFound();

  const [{ data: matchData }, { data: inviteData }] = await Promise.all([
    supabase
      .from("matches")
      .select(SAVED_MATCH_COLUMNS)
      .eq("tournament_id", id)
      .order("round")
      .order("match_no"),
    supabase
      .from("scorekeeper_invitations")
      .select("id, email, scope, expires_at, accepted_at, revoked_at, created_at, email_sent_at, scorekeeper_invitation_matches(match_id)")
      .eq("tournament_id", id)
      .order("created_at", { ascending: false }),
  ]);

  const matches = ((matchData ?? []) as unknown as {
    id: string;
    round_label: string;
    match_no: number;
    group_label: string | null;
    scheduled_at: string | null;
    round: number;
  }[]).map((m) => ({
    id: m.id,
    label: savedMatchTitle(t.format, m),
    when: m.scheduled_at ? new Date(m.scheduled_at).toLocaleString("en-GB") : null,
  }));

  const matchName = new Map(matches.map((m) => [m.id, m.label]));
  const invitations = ((inviteData ?? []) as unknown as {
    id: string;
    email: string | null;
    scope: string;
    expires_at: string;
    accepted_at: string | null;
    revoked_at: string | null;
    created_at: string;
    scorekeeper_invitation_matches: { match_id: string }[];
    email_sent_at: string | null;
  }[]).map((row) => ({
    ...row,
    matchIds: (row.scorekeeper_invitation_matches ?? []).map((im) => im.match_id),
    scorekeeper_invitation_matches: undefined,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Scorekeepers"
        actions={
          <Link href={`/dashboard/tournaments/${t.id}`} className="text-sm font-semibold underline">
            Back to tournament
          </Link>
        }
      />
      <p className="max-w-2xl text-sm text-ink-2">
        Invite people to record scores and match events — either for every match or for
        specific matches. Invited scorekeepers cannot change tournament settings, registrations,
        payments or confirm results.
      </p>
      <ScorekeeperPanel tournamentId={t.id} matches={matches} invitations={invitations} />
      {invitations.some((i) => i.matchIds.length > 0) && (
        <p className="text-xs text-muted">
          Match assignments:{" "}
          {invitations
            .flatMap((i) => i.matchIds)
            .filter((v, i, a) => a.indexOf(v) === i)
            .map((mid) => matchName.get(mid) ?? mid)
            .join(", ")}
        </p>
      )}
    </div>
  );
}
