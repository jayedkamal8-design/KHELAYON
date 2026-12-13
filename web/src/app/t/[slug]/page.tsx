import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import {
  TOURNAMENT_COLUMNS,
  formatDate,
  formatFee,
  formatInfo,
  participantLabel,
  sportInfo,
  type Tournament,
} from "@/lib/tournamentMeta";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-line py-3">
      <dt className="text-[11px] font-semibold uppercase tracking-widest text-muted">
        {label}
      </dt>
      <dd className="mt-1 whitespace-pre-line">{value}</dd>
    </div>
  );
}

async function PublicTournament({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!SLUG.test(slug) || slug.length > 80) notFound();

  const supabase = await createClient();
  // Only PUBLISHED tournaments are ever shown here, even to their owner.
  const { data, error } = await supabase
    .from("tournaments")
    .select(TOURNAMENT_COLUMNS)
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  if (error) throw new Error("Could not load tournament");
  if (!data) notFound();
  const t = data as unknown as Tournament;
  const sport = sportInfo(t.sport);

  const { data: fixtureData } = await supabase.rpc("public_fixtures", { p_slug: slug });
  const fixtures = (fixtureData ?? []) as {
    round: number;
    match_no: number;
    round_label: string;
    home_name: string;
    away_name: string;
    status: string;
  }[];
  const rounds = new Map<number, { label: string; items: typeof fixtures }>();
  for (const f of fixtures) {
    const r = rounds.get(f.round) ?? { label: f.round_label, items: [] };
    r.items.push(f);
    rounds.set(f.round, r);
  }

  return (
    <>
      <title>{`${t.name} | Khelayon`}</title>
      <section className="bg-night text-white">
        <div className="mx-auto max-w-6xl px-5 py-14 lg:py-20">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-white/70">
            <span aria-hidden className={`h-2.5 w-2.5 ${sport?.dot ?? "bg-muted"}`} />
            {sport?.label ?? t.sport} · {formatInfo(t.format)?.label ?? t.format}
          </p>
          <h1 className="mt-3 font-display text-5xl font-black uppercase leading-[0.95] tracking-tight sm:text-7xl">
            {t.name}
          </h1>
          {t.description && (
            <p className="mt-6 max-w-2xl whitespace-pre-line text-lg text-white/80">
              {t.description}
            </p>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-12">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
          Tournament details
        </h2>
        <dl className="mt-2 grid border-t border-ink/20 sm:grid-cols-2 sm:gap-x-10">
          <Fact label="Participants" value={participantLabel(t.participant_type)} />
          <Fact label="Starts" value={formatDate(t.start_date)} />
          <Fact label="Ends" value={formatDate(t.end_date)} />
          <Fact label="Registration closes" value={formatDate(t.registration_deadline)} />
          <Fact label="Entry fee" value={formatFee(t.entry_fee, t.entry_fee_currency)} />
          <Fact label="Fee notes" value={t.entry_fee_notes ?? "Not set"} />
          <Fact label="Venue" value={t.venue_notes ?? "Not set"} />
        </dl>

        {rounds.size > 0 && (
          <div className="mt-12">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
              Fixtures
            </h2>
            <div className="mt-4 space-y-8">
              {[...rounds.entries()].map(([round, r]) => (
                <section key={round} aria-label={r.label}>
                  <h3 className="font-display text-xl font-extrabold uppercase tracking-wide">
                    {r.label}
                  </h3>
                  <ul className="mt-2 border-t border-ink/20">
                    {r.items.map((f) => (
                      <li
                        key={`${f.round}.${f.match_no}`}
                        className="flex items-center gap-3 border-b border-line py-3 font-medium"
                      >
                        <span className="flex-1 text-right">{f.home_name}</span>
                        <span className="text-sm font-semibold text-muted">v</span>
                        <span className="flex-1">{f.away_name}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        )}

        <p className="mt-10 max-w-xl border border-line bg-surface p-5 text-sm text-muted">
          Online registration, match times and results are not available on
          Khelayon yet. Contact the organizer for entry details.
        </p>
      </section>
    </>
  );
}

export default function PublicTournamentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <>
      <SiteHeader />
      <main>
        <Suspense fallback={<p className="px-5 py-12 text-muted">Loading...</p>}>
          <PublicTournament params={params} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
