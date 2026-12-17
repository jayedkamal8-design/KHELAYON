import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/Skeleton";
import { StandingsView } from "@/components/StandingsView";
import { loadPublicTournament } from "@/lib/publicTournament";

export default function PublicStandingsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-5 py-12"><ListSkeleton rows={6} /></div>}>
      <StandingsContent params={params} />
    </Suspense>
  );
}

async function StandingsContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { t, standingTables } = await loadPublicTournament(slug);

  return (
    <section className="mx-auto max-w-6xl px-5 py-10">
      <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
        Standings
      </h2>

      {standingTables.length > 0 ? (
        <div className="mt-6 space-y-10">
          {standingTables.map((table) => (
            <div key={table.label ?? "all"}>
              {table.label && (
                <h3 className="font-display text-xl font-extrabold uppercase tracking-wide">
                  {table.label}
                </h3>
              )}
              <div className={table.label ? "mt-3" : "mt-3"}>
                <StandingsView sport={t.sport} rows={table.rows} />
              </div>
            </div>
          ))}
          <p className="text-sm text-muted">
            Tables update automatically as results are confirmed.
          </p>
        </div>
      ) : t.format === "knockout" || t.format === "single_elimination" ? (
        <div className="mt-6 border border-line bg-surface p-5 text-sm text-muted">
          This tournament is a knockout — every match eliminates a team. See
          the{" "}
          <Link href={`/t/${slug}/fixtures`} className="font-semibold underline">
            fixtures
          </Link>{" "}
          for the bracket.
        </div>
      ) : (
        <div className="mt-6 border border-line bg-surface p-5 text-sm text-muted">
          Standings appear once fixtures and confirmed results exist.
        </div>
      )}
    </section>
  );
}
