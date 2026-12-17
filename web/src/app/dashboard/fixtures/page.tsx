import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { ButtonLink } from "@/components/Button";
import {
  loadDashboardMatches,
  formatKick,
} from "@/lib/dashboardMatches";
import { savedMatchTitle } from "@/lib/fixtureDisplay";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Loading } from "@/components/Loading";

function timeKey(iso: string | null): string {
  return iso ?? "9999-12-31";
}

async function FixturesLoader() {
  const supabase = await createClient();
  const { matches, tournamentById, nameOf } = await loadDashboardMatches(supabase);

  const upcoming = matches
    .filter((m) => m.status === "scheduled")
    .sort(
      (a, b) =>
        timeKey(a.scheduled_at).localeCompare(timeKey(b.scheduled_at)) ||
        a.round - b.round ||
        a.match_no - b.match_no
    )
    .slice(0, 40);

  return (
    <div className="space-y-8">
      <PageHeader
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Fixtures & schedule" }]}
        eyebrow="All your tournaments"
        title="Fixtures & schedule"
        description="Upcoming matches across every tournament you manage, with kick-off times."
      />

      {upcoming.length === 0 ? (
        <EmptyState
          title="No upcoming matches"
          text="Scheduled matches from all your tournaments show up here with their kick-off time."
          action={
            <ButtonLink href="/dashboard/tournaments" variant="accent">
              Go to tournaments
            </ButtonLink>
          }
        />
      ) : (
        <ul className="border-t border-ink/20">
          {upcoming.map((m) => {
            const t = tournamentById.get(m.tournament_id);
            const when = formatKick(m.scheduled_at);
            return (
              <li
                key={m.id}
                className="grid gap-1 border-b border-line py-3 sm:grid-cols-[9rem_1fr_auto] sm:items-center sm:gap-4"
              >
                <span
                  className={`text-xs font-semibold uppercase tracking-wider ${
                    when ? "text-ink-2" : "text-muted"
                  }`}
                >
                  {when ?? "No time set"}
                </span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link
                    href={`/dashboard/tournaments/${m.tournament_id}/matches/${m.id}`}
                    className="font-medium underline"
                  >
                    {savedMatchTitle(t?.format ?? "", m)}
                  </Link>
                  <span className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                    <span className="truncate text-right">{nameOf(m.home_entry_id)}</span>
                    <span className="text-muted">v</span>
                    <span className="truncate">{nameOf(m.away_entry_id)}</span>
                  </span>
                </span>
                <span className="text-xs text-muted">{t?.name ?? "Tournament"}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function FixturesOverviewPage() {
  return (
    <Suspense fallback={<Loading />}>
      <FixturesLoader />
    </Suspense>
  );
}
