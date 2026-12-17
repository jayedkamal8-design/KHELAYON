import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getMyTournaments, getWorkspaces } from "@/lib/tournaments";
import { ButtonLink } from "@/components/Button";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { TournamentRow } from "@/components/dashboard/TournamentRow";
import {
  Pagination,
  parsePagination,
} from "@/components/dashboard/Pagination";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { ListSkeleton } from "@/components/Skeleton";

async function TournamentList({
  page,
  pageSize,
}: {
  page: number;
  pageSize: number;
}) {
  const supabase = await createClient();
  const workspaces = await getWorkspaces(supabase);
  const tournaments = await getMyTournaments(
    supabase,
    workspaces.map((w) => w.id)
  );

  const pages = Math.max(1, Math.ceil(tournaments.length / pageSize));
  const current = Math.min(page, pages);
  const start = (current - 1) * pageSize;
  const pageRows = tournaments.slice(start, start + pageSize);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "My tournaments" },
        ]}
        eyebrow={`${tournaments.length} ${
          tournaments.length === 1 ? "tournament" : "tournaments"
        }`}
        title="My tournaments"
        actions={
          <ButtonLink href="/dashboard/tournaments/new" variant="accent">
            <Plus size={16} aria-hidden />
            New tournament
          </ButtonLink>
        }
      />

      {tournaments.length === 0 ? (
        <EmptyState
          title="No tournaments yet"
          text="Create a tournament to set up its sport, format, dates and entry details."
          action={
            <ButtonLink href="/dashboard/tournaments/new" variant="accent">
              Create tournament
            </ButtonLink>
          }
        />
      ) : (
        <div>
          <div className="hidden border-b border-ink/20 pb-2 text-[11px] font-semibold uppercase tracking-widest text-muted sm:grid sm:grid-cols-[1fr_13rem_8rem_6rem] sm:gap-4 sm:px-2">
            <span>Name</span>
            <span>Sport and format</span>
            <span>Starts</span>
            <span>Status</span>
          </div>
          <ul className="border-t border-ink/20 sm:border-t-0">
            {pageRows.map((t) => (
              <TournamentRow key={t.id} t={t} />
            ))}
          </ul>
          <Pagination
            basePath="/dashboard/tournaments"
            page={current}
            pageSize={pageSize}
            total={tournaments.length}
          />
        </div>
      )}
    </div>
  );
}

export default async function TournamentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { page, pageSize } = parsePagination(await searchParams);
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <TournamentList page={page} pageSize={pageSize} />
    </Suspense>
  );
}
