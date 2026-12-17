import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { ButtonLink } from "@/components/Button";
import { loadDashboardMatches } from "@/lib/dashboardMatches";
import { formatInfo } from "@/lib/tournamentMeta";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Loading } from "@/components/Loading";

async function StandingsOverviewLoader() {
  const supabase = await createClient();
  const { tournaments, matches } = await loadDashboardMatches(supabase);

  const matchCount = new Map<string, number>();
  for (const m of matches) {
    matchCount.set(m.tournament_id, (matchCount.get(m.tournament_id) ?? 0) + 1);
  }

  const withTables = tournaments.filter(
    (t) => t.format === "round_robin" || t.format === "groups"
  );

  return (
    <div className="space-y-8">
      <PageHeader
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Results & standings" }]}
        eyebrow="All your tournaments"
        title="Results & standings"
        description="League and group tables for every round-robin or group tournament you run."
      />

      {withTables.length === 0 ? (
        <EmptyState
          title="No league or group tournaments yet"
          text="Standings appear for round-robin and group-stage tournaments once they have fixtures."
          action={
            <ButtonLink href="/dashboard/tournaments/new" variant="accent">
              New tournament
            </ButtonLink>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {withTables.map((t) => (
            <li key={t.id} className="border border-line bg-surface p-5">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-muted">
                {formatInfo(t.format)?.label ?? t.format}
              </p>
              <h2 className="mt-1 font-display text-2xl font-black uppercase leading-tight">
                <Link href={`/dashboard/tournaments/${t.id}/standings`} className="underline">
                  {t.name}
                </Link>
              </h2>
              <p className="mt-2 text-sm text-ink-2">
                {matchCount.get(t.id) ?? 0}{" "}
                {(matchCount.get(t.id) ?? 0) === 1 ? "match" : "matches"} scheduled.
              </p>
              <div className="mt-4">
                <ButtonLink
                  href={`/dashboard/tournaments/${t.id}/standings`}
                  variant="secondary"
                >
                  View table
                </ButtonLink>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function StandingsOverviewPage() {
  return (
    <Suspense fallback={<Loading />}>
      <StandingsOverviewLoader />
    </Suspense>
  );
}
