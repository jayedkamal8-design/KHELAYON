import { Suspense } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Goal,
  Plus,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getMyTournaments, getWorkspaces } from "@/lib/tournaments";
import { formatKick } from "@/lib/fixtureDisplay";
import { Button, ButtonLink } from "@/components/Button";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { TournamentRow } from "@/components/dashboard/TournamentRow";
import { Loading } from "@/components/Loading";

const sectionTitle =
  "text-xs font-semibold uppercase tracking-widest text-muted";

const quickLinks = [
  {
    href: "/dashboard/fixtures",
    title: "Fixtures & schedule",
    text: "Every upcoming match across your tournaments, with kick-off times.",
  },
  {
    href: "/dashboard/matches",
    title: "Live scoring",
    text: "Results waiting for confirmation, live matches and recent results.",
  },
  {
    href: "/dashboard/standings",
    title: "Results & standings",
    text: "League tables and group tables for your tournaments.",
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
  const latest = tournaments[0] ?? null;

  let awaitingReview = 0;
  let awaitingResults = 0;
  let soonCount = 0;
  let nextKick: string | null = null;
  if (tournaments.length > 0) {
    const ids = tournaments.map((t) => t.id);
    const { count } = await supabase
      .from("entries")
      .select("id", { count: "exact", head: true })
      .in("tournament_id", ids)
      .eq("status", "submitted");
    awaitingReview = count ?? 0;

    const { count: waiting } = await supabase
      .from("matches")
      .select("id", { count: "exact", head: true })
      .in("tournament_id", ids)
      .eq("status", "awaiting_confirmation");
    awaitingResults = waiting ?? 0;

    const now = new Date();
    const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const { data: soonRows } = await supabase
      .from("matches")
      .select("scheduled_at")
      .in("tournament_id", ids)
      .eq("status", "scheduled")
      .not("scheduled_at", "is", null)
      .order("scheduled_at", { ascending: true })
      .limit(50);
    const soon = (soonRows ?? []).filter((r) => {
      const at = r.scheduled_at ? new Date(r.scheduled_at) : null;
      return at !== null && at >= now && at <= in24h;
    });
    soonCount = soon.length;
    nextKick = soon[0]?.scheduled_at ?? null;
  }
  const recent = tournaments.slice(0, 5);

  const addParticipantHref = latest
    ? `/dashboard/tournaments/${latest.id}/entries/new`
    : "/dashboard/tournaments";
  const fixturesHref = latest
    ? `/dashboard/tournaments/${latest.id}/fixtures`
    : "/dashboard/fixtures";

  const attention: React.ReactNode[] = [];
  if (awaitingReview > 0) {
    attention.push(
      <li key="review">
        <span className="font-display text-2xl font-black tabular-nums">
          {awaitingReview}
        </span>{" "}
        {awaitingReview === 1 ? "entry is" : "entries are"} awaiting review or
        payment.{" "}
        <Link href="/dashboard/tournaments" className="font-semibold underline">
          Open a tournament
        </Link>
      </li>
    );
  }
  if (awaitingResults > 0) {
    attention.push(
      <li key="results">
        <span className="font-display text-2xl font-black tabular-nums">
          {awaitingResults}
        </span>{" "}
        {awaitingResults === 1 ? "result is" : "results are"} waiting for
        confirmation.{" "}
        <Link
          href="/dashboard/matches"
          className="font-semibold underline"
        >
          Open match centre
        </Link>
      </li>
    );
  }
  if (soonCount > 0) {
    attention.push(
      <li key="soon">
        <span className="font-display text-2xl font-black tabular-nums">
          {soonCount}
        </span>{" "}
        {soonCount === 1 ? "match kicks" : "matches kick"} off in the next 24
        hours{nextKick ? ` — next at ${formatKick(nextKick) ?? "TBA"}` : ""}.{" "}
        <Link href="/dashboard/fixtures" className="font-semibold underline">
          Open schedule
        </Link>
      </li>
    );
  }
  if (drafts.length > 0) {
    attention.push(
      <li key="drafts">
        <span className="font-display text-2xl font-black tabular-nums">
          {drafts.length}
        </span>{" "}
        {drafts.length === 1 ? "tournament is" : "tournaments are"} still in
        draft.{" "}
        <Link href="/dashboard/tournaments" className="font-semibold underline">
          View tournaments
        </Link>
      </li>
    );
  }

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow={
          workspaces.map((w) => w.name).join(", ") || "No workspace found"
        }
        title="Overview"
        description={
          tournaments.length > 0
            ? `What needs you across ${tournaments.length} ${
                tournaments.length === 1 ? "tournament" : "tournaments"
              }.`
            : "Create your first tournament to get started."
        }
        actions={
          <ButtonLink href="/dashboard/tournaments/new" variant="accent">
            <Plus size={16} aria-hidden />
            Create tournament
          </ButtonLink>
        }
      />

      <section aria-labelledby="quick">
        <h2 id="quick" className={sectionTitle}>
          Quick actions
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <ButtonLink href="/dashboard/tournaments/new" variant="accent">
            <Plus size={16} aria-hidden />
            Create tournament
          </ButtonLink>
          <ButtonLink href={addParticipantHref} variant="secondary">
            <UserPlus size={16} aria-hidden />
            Add participant
          </ButtonLink>
          <ButtonLink href={fixturesHref} variant="secondary">
            <CalendarDays size={16} aria-hidden />
            Generate fixtures
          </ButtonLink>
          <ButtonLink href="/dashboard/matches" variant="secondary">
            <Goal size={16} aria-hidden />
            Enter score
          </ButtonLink>
          {latest ? (
            <ButtonLink
              href={`/dashboard/tournaments/${latest.id}/scorekeepers`}
              variant="secondary"
            >
              <UserCheck size={16} aria-hidden />
              Invite scorekeeper
            </ButtonLink>
          ) : (
            <Button
              type="button"
              disabled
              title="Create a tournament first."
            >
              <UserCheck size={16} aria-hidden />
              Invite scorekeeper
            </Button>
          )}
        </div>
        {latest && (
          <p className="mt-2 text-xs text-muted">
            “Add participant” and “Generate fixtures” act on your latest
            tournament: {latest.name}.
          </p>
        )}
      </section>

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
          ) : attention.length === 0 ? (
            <p>Nothing needs your attention. You are all caught up.</p>
          ) : (
            <ul className="space-y-2">{attention}</ul>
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
          Across all tournaments
        </h2>
        <div className="mt-3 grid gap-px bg-line sm:grid-cols-3">
          {quickLinks.map((c) => (
            <Link
              key={c.href}
              href={c.href}
              className="bg-canvas p-4 hover:bg-surface"
            >
              <p className="font-semibold underline">{c.title}</p>
              <p className="mt-1 text-sm text-muted">{c.text}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Overview />
    </Suspense>
  );
}
