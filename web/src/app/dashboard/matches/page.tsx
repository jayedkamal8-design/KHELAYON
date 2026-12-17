import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { ButtonLink } from "@/components/Button";
import { loadDashboardMatches, formatKick, type MyMatch } from "@/lib/dashboardMatches";
import { savedMatchTitle } from "@/lib/fixtureDisplay";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Loading } from "@/components/Loading";

const STATUS_LABELS: Record<string, string> = {
  live: "Live now",
  awaiting_confirmation: "Waiting for confirmation",
  completed: "Completed",
  scheduled: "Scheduled",
};

function Row({
  m,
  tournamentName,
  format,
  nameOf,
  label,
}: {
  m: MyMatch;
  tournamentName: string;
  format: string;
  nameOf: (id: string | null) => string;
  label?: string;
}) {
  const when = formatKick(m.scheduled_at);
  return (
    <li className="grid gap-1 border-b border-line py-3 sm:grid-cols-[9rem_1fr_auto] sm:items-center sm:gap-4">
      <span className="text-xs font-semibold uppercase tracking-wider text-muted">
        {label ?? (when ?? STATUS_LABELS[m.status] ?? m.status)}
      </span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link
          href={`/dashboard/tournaments/${m.tournament_id}/matches/${m.id}`}
          className="font-medium underline"
        >
          {savedMatchTitle(format, m)}
        </Link>
        <span className="flex min-w-0 flex-1 items-center gap-2 text-sm">
          <span className="truncate text-right">{nameOf(m.home_entry_id)}</span>
          <span className="text-muted">v</span>
          <span className="truncate">{nameOf(m.away_entry_id)}</span>
        </span>
      </span>
      <span className="text-xs text-muted">{tournamentName}</span>
    </li>
  );
}

async function MatchCentreLoader() {
  const supabase = await createClient();
  const { matches, tournamentById, nameOf } = await loadDashboardMatches(supabase);

  const needsConfirmation = matches.filter(
    (m) => m.status === "awaiting_confirmation"
  );
  const inPlay = matches.filter((m) => m.status === "live");
  const recent = matches
    .filter((m) => m.status === "completed")
    .sort((a, b) => timeKeyDesc(a.scheduled_at, b.scheduled_at))
    .slice(0, 15);

  function timeKeyDesc(a: string | null, b: string | null): number {
    return (b ?? "").localeCompare(a ?? "");
  }

  const groups: { title: string; hint: string; rows: typeof matches }[] = [
    {
      title: "Waiting for confirmation",
      hint: "A score has been entered; the owner or manager confirms it.",
      rows: needsConfirmation,
    },
    { title: "Live now", hint: "Matches being scored right now.", rows: inPlay },
    {
      title: "Recently completed",
      hint: "The last finished matches across your tournaments.",
      rows: recent,
    },
  ].filter((g) => g.rows.length > 0);

  return (
    <div className="space-y-10">
      <PageHeader
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Live scoring" }]}
        eyebrow="All your tournaments"
        title="Live scoring"
        description="Matches waiting for confirmation, live matches and recent results."
      />

      {groups.length === 0 ? (
        <EmptyState
          title="Nothing needs you right now"
          text="Matches waiting for confirmation, live matches and recent results appear here."
          action={
            <ButtonLink href="/dashboard/tournaments" variant="accent">
              Go to tournaments
            </ButtonLink>
          }
        />
      ) : (
        groups.map((g) => (
          <section key={g.title} aria-label={g.title}>
            <h2 className="font-display text-xl font-extrabold uppercase tracking-wide">
              {g.title}{" "}
              <span className="text-base font-semibold text-muted">({g.rows.length})</span>
            </h2>
            <p className="mt-1 text-sm text-ink-2">{g.hint}</p>
            <ul className="mt-3 border-t border-ink/20">
              {g.rows.map((m) => (
                <Row
                  key={m.id}
                  m={m}
                  tournamentName={tournamentById.get(m.tournament_id)?.name ?? "Tournament"}
                  format={tournamentById.get(m.tournament_id)?.format ?? ""}
                  nameOf={nameOf}
                />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

export default function MatchCentrePage() {
  return (
    <Suspense fallback={<Loading />}>
      <MatchCentreLoader />
    </Suspense>
  );
}
