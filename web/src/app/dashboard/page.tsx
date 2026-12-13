import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getMyTournaments, getWorkspaces } from "@/lib/tournaments";
import { ButtonLink } from "@/components/Button";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { TournamentRow } from "@/components/dashboard/TournamentRow";

const sectionTitle =
  "text-xs font-semibold uppercase tracking-widest text-muted";

const comingLater = [
  {
    title: "Upcoming matches",
    text: "Matches appear here once fixtures can be created.",
  },
  {
    title: "Recent results",
    text: "Results appear here once scoring is available.",
  },
];

async function Overview() {
  const supabase = await createClient();
  const workspaces = await getWorkspaces(supabase);
  const tournaments = await getMyTournaments(
    supabase,
    workspaces.map((w) => w.id)
  );
  const drafts = tournaments.filter((t) => t.status === "draft");

  let awaitingReview = 0;
  let awaitingResults = 0;
  if (tournaments.length > 0) {
    const { count } = await supabase
      .from("entries")
      .select("id", { count: "exact", head: true })
      .in(
        "tournament_id",
        tournaments.map((t) => t.id)
      )
      .eq("status", "submitted");
    awaitingReview = count ?? 0;

    const { count: waiting } = await supabase
      .from("matches")
      .select("id", { count: "exact", head: true })
      .in(
        "tournament_id",
        tournaments.map((t) => t.id)
      )
      .eq("status", "awaiting_confirmation");
    awaitingResults = waiting ?? 0;
  }
  const recent = tournaments.slice(0, 5);

  return (
    <div className="space-y-12">
      <header>
        <p className={sectionTitle}>
          Workspace: {workspaces.map((w) => w.name).join(", ") || "none found"}
        </p>
        <h1 className="mt-1 font-display text-5xl font-black uppercase tracking-tight">
          Overview
        </h1>
      </header>

      <section aria-labelledby="attention">
        <h2 id="attention" className={sectionTitle}>
          Needs your attention
        </h2>
        <div className="mt-3 border-t border-ink/20 py-4 text-sm">
          {tournaments.length === 0 ? (
            <p>
              You have no tournaments yet.{" "}
              <Link
                href="/dashboard/tournaments/new"
                className="font-semibold underline"
              >
                Create your first tournament
              </Link>
              .
            </p>
          ) : drafts.length === 0 && awaitingReview === 0 && awaitingResults === 0 ? (
            <p>Nothing needs your attention.</p>
          ) : (
            <ul className="space-y-2">
              {awaitingReview > 0 && (
                <li>
                  <span className="font-display text-2xl font-black tabular-nums">
                    {awaitingReview}
                  </span>{" "}
                  {awaitingReview === 1 ? "entry is" : "entries are"} awaiting
                  review.{" "}
                  <Link href="/dashboard/tournaments" className="font-semibold underline">
                    Open a tournament
                  </Link>
                </li>
              )}
              {awaitingResults > 0 && (
                <li>
                  <span className="font-display text-2xl font-black tabular-nums">
                    {awaitingResults}
                  </span>{" "}
                  {awaitingResults === 1 ? "result is" : "results are"} waiting for
                  confirmation.{" "}
                  <Link href="/dashboard/tournaments" className="font-semibold underline">
                    Open a tournament
                  </Link>
                </li>
              )}
              {drafts.length > 0 && (
                <li>
                  <span className="font-display text-2xl font-black tabular-nums">
                    {drafts.length}
                  </span>{" "}
                  {drafts.length === 1 ? "tournament is" : "tournaments are"} still
                  in draft.{" "}
                  <Link href="/dashboard/tournaments" className="font-semibold underline">
                    View tournaments
                  </Link>
                </li>
              )}
            </ul>
          )}
        </div>
      </section>

      <section aria-labelledby="tournaments">
        <div className="flex items-end justify-between gap-4">
          <h2 id="tournaments" className={sectionTitle}>
            Your tournaments
          </h2>
          {tournaments.length > 0 && (
            <Link
              href="/dashboard/tournaments"
              className="text-sm font-semibold underline"
            >
              View all ({tournaments.length})
            </Link>
          )}
        </div>
        {recent.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              title="No tournaments yet"
              text="Create a tournament to set up its sport, format, dates and entry details."
              action={
                <ButtonLink href="/dashboard/tournaments/new" variant="accent">
                  Create tournament
                </ButtonLink>
              }
            />
          </div>
        ) : (
          <ul className="mt-3 border-t border-ink/20">
            {recent.map((t) => (
              <TournamentRow key={t.id} t={t} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="later">
        <h2 id="later" className={sectionTitle}>
          Not available yet
        </h2>
        <div className="mt-3 grid gap-px bg-line sm:grid-cols-3">
          {comingLater.map((c) => (
            <div key={c.title} className="bg-canvas p-4">
              <p className="font-semibold">{c.title}</p>
              <p className="mt-1 text-sm text-muted">{c.text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading...</p>}>
      <Overview />
    </Suspense>
  );
}
