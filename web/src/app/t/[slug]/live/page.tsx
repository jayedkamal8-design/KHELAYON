import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/Skeleton";
import { formatKick } from "@/lib/fixtureDisplay";
import { loadPublicTournament } from "@/lib/publicTournament";

export default function PublicLiveHubPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-5 py-12"><ListSkeleton rows={5} /></div>}>
      <LiveHubContent params={params} />
    </Suspense>
  );
}

async function LiveHubContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { live, upcoming } = await loadPublicTournament(slug);
  const nextUp = upcoming.slice(0, 12);

  return (
    <section className="mx-auto max-w-6xl px-5 py-10">
      <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
        Live
      </h2>

      {live.length === 0 ? (
        <p className="mt-6 border border-line bg-surface p-5 text-sm text-muted">
          No match is live right now. Check the{" "}
          <Link
            href={`/t/${slug}/fixtures`}
            className="font-semibold underline"
          >
            fixtures
          </Link>{" "}
          for what is coming up.
        </p>
      ) : (
        <ul className="mt-6 border-t border-ink/20">
          {live.map((f) => (
            <li key={f.match_id} className="border-b border-line">
              <Link
                href={`/t/${slug}/live/${f.match_id}`}
                className="flex items-center gap-3 py-4 font-medium hover:bg-surface"
              >
                <span className="rounded-sm bg-accent px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-ink">
                  Live
                </span>
                <span className="flex-1 text-right">{f.home_name}</span>
                <span className="text-sm font-semibold text-muted">v</span>
                <span className="flex-1">{f.away_name}</span>
                <span className="hidden text-xs font-semibold uppercase tracking-wider text-muted sm:block">
                  {f.group_label ? `Group ${f.group_label}` : f.round_label}
                </span>
                <span className="text-xs font-bold uppercase tracking-wider underline">
                  Watch
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {nextUp.length > 0 && (
        <div className="mt-12">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
            Up next
          </h2>
          <ul className="mt-4 border-t border-ink/20">
            {nextUp.map((f) => (
              <li key={f.match_id} className="border-b border-line">
                <Link
                  href={`/t/${slug}/live/${f.match_id}`}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 font-medium hover:bg-surface"
                >
                  <span className="w-32 shrink-0 text-xs font-semibold uppercase tracking-wider text-muted">
                    {formatKick(f.scheduled_at) ?? "Time TBA"}
                  </span>
                  <span className="flex-1 text-right">{f.home_name}</span>
                  <span className="text-sm font-semibold text-muted">v</span>
                  <span className="flex-1">{f.away_name}</span>
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                    {f.group_label ? `Group ${f.group_label}` : f.round_label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
