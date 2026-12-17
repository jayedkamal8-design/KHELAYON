import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/Skeleton";
import { formatKick } from "@/lib/fixtureDisplay";
import { loadPublicTournament } from "@/lib/publicTournament";

export default function PublicFixturesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-5 py-12"><ListSkeleton rows={7} /></div>}>
      <FixturesContent params={params} />
    </Suspense>
  );
}

async function FixturesContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { fixtures, rounds } = await loadPublicTournament(slug);

  return (
    <section className="mx-auto max-w-6xl px-5 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
            Fixtures
          </h2>
          <p className="mt-1 font-display text-3xl font-black uppercase tracking-tight">
            {fixtures.length} {fixtures.length === 1 ? "match" : "matches"}
          </p>
        </div>
        <p className="text-sm text-muted">
          {fixtures.filter((f) => f.status === "live").length} live now
        </p>
      </div>

      {rounds.size === 0 ? (
        <p className="mt-8 border border-line bg-surface p-5 text-sm text-muted">
          Fixtures have not been published yet. Check back soon.
        </p>
      ) : (
        <div className="mt-8 space-y-10">
          {[...rounds.entries()].map(([round, r]) => (
            <section key={round} aria-label={r.label}>
              <h3 className="font-display text-xl font-extrabold uppercase tracking-wide">
                {r.label}
              </h3>
              <ul className="mt-2 border-t border-ink/20">
                {r.items.map((f) => (
                  <li
                    key={`${f.round}.${f.match_no}`}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-3 font-medium"
                  >
                    <span className="w-28 shrink-0 text-xs font-semibold uppercase tracking-wider text-muted">
                      {formatKick(f.scheduled_at) ?? "Time TBA"}
                    </span>
                    <span className="flex-1 text-right">{f.home_name}</span>
                    <span className="text-sm font-semibold text-muted">v</span>
                    <span className="flex-1">{f.away_name}</span>
                    {f.group_label && (
                      <span className="rounded-sm border border-line px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted">
                        Group {f.group_label}
                      </span>
                    )}
                    {f.status === "live" ? (
                      <Link
                        href={`/t/${slug}/live/${f.match_id}`}
                        className="rounded-sm bg-accent px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-ink"
                      >
                        Live
                      </Link>
                    ) : (
                      <Link
                        href={`/t/${slug}/live/${f.match_id}`}
                        className="text-[11px] font-bold uppercase tracking-wider text-muted underline"
                      >
                        Match
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
