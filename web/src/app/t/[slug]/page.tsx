import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/Skeleton";
import { ShareButton } from "@/components/ShareButton";
import { RegistrationPanel } from "@/components/RegistrationPanel";
import { QrShare } from "@/components/QrShare";
import { StandingsView } from "@/components/StandingsView";
import { resultText } from "@/lib/resultDisplay";
import { formatKick } from "@/lib/fixtureDisplay";
import { loadPublicTournament } from "@/lib/publicTournament";
import {
  formatDate,
  formatFee,
  participantLabel,
} from "@/lib/tournamentMeta";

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

const SECTIONS = [
  { seg: "fixtures", label: "Fixtures", hint: "Every match, round by round" },
  { seg: "standings", label: "Standings", hint: "Tables and group ranks" },
  { seg: "results", label: "Results", hint: "Confirmed scores" },
  { seg: "live", label: "Live", hint: "Matches in progress" },
] as const;

export default function PublicOverviewPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-5 py-12"><ListSkeleton rows={6} /></div>}>
      <OverviewContent params={params} />
    </Suspense>
  );
}

async function OverviewContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { t, organizer, fixtures, results, live, upcoming, standingTables, registration } =
    await loadPublicTournament(slug);

  const recentResults = results.slice(-5).reverse();
  const nextUp = upcoming.slice(0, 3);

  return (
    <section className="mx-auto max-w-6xl px-5 py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        {t.description && (
          <p className="max-w-2xl whitespace-pre-line text-lg text-ink-2">
            {t.description}
          </p>
        )}
        <ShareButton title={t.name} />
      </div>

      <RegistrationPanel
        slug={t.slug}
        participantType={t.participant_type}
        entryFee={t.entry_fee}
        entryFeeCurrency={t.entry_fee_currency}
        entryFeeNotes={t.entry_fee_notes}
        registration={registration}
      />

      {organizer && (
        <Link
          href={`/org/${organizer.org_id}`}
          className="mt-6 flex items-center gap-4 border border-line bg-surface p-4 transition hover:bg-canvas"
        >
          {organizer.org_logo_url || organizer.organizer_avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={organizer.org_logo_url ?? organizer.organizer_avatar_url ?? ""}
              alt=""
              className="h-12 w-12 border border-line object-cover"
            />
          ) : (
            <span
              aria-hidden
              className="flex h-12 w-12 items-center justify-center bg-ink font-display text-lg font-black text-white"
            >
              {organizer.org_name.charAt(0).toUpperCase()}
            </span>
          )}
          <span className="min-w-0">
            <span className="block text-[11px] font-bold uppercase tracking-widest text-muted">
              Organizer{organizer.org_location ? ` · ${organizer.org_location}` : ""}
            </span>
            <span className="block truncate font-semibold">
              {organizer.org_name}
            </span>
          </span>
          <span className="ml-auto shrink-0 text-sm font-semibold underline">
            View organizer
          </span>
        </Link>
      )}

      <h2 className="mt-10 text-xs font-semibold uppercase tracking-widest text-muted">
        Tournament details
      </h2>
      <dl className="mt-2 grid border-t border-ink/20 sm:grid-cols-2 sm:gap-x-10">
        <Fact label="Participants" value={participantLabel(t.participant_type)} />
        <Fact label="Starts" value={formatDate(t.start_date)} />
        <Fact label="Ends" value={formatDate(t.end_date)} />
        <Fact
          label="Registration closes"
          value={formatDate(t.registration_deadline)}
        />
        <Fact
          label="Entry fee"
          value={formatFee(t.entry_fee, t.entry_fee_currency)}
        />
        <Fact label="Fee notes" value={t.entry_fee_notes ?? "Not set"} />
        <Fact label="Venue" value={t.venue_notes ?? "Not set"} />
      </dl>

      <div className="mt-10 grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-4">
        {SECTIONS.map(({ seg, label, hint }) => (
          <Link
            key={seg}
            href={`/t/${slug}/${seg}`}
            className="group bg-canvas p-5 transition-colors hover:bg-surface"
          >
            <p className="font-display text-2xl font-black uppercase tracking-tight">
              {label}
            </p>
            <p className="mt-1 text-sm text-muted">{hint}</p>
          </Link>
        ))}
      </div>

      {live.length > 0 && (
        <div className="mt-12">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
            Live now
          </h2>
          <ul className="mt-4 border-t border-ink/20">
            {live.map((f) => (
              <li key={f.match_id} className="border-b border-line">
                <Link
                  href={`/t/${slug}/live/${f.match_id}`}
                  className="flex items-center gap-3 py-3 font-medium hover:bg-surface"
                >
                  <span className="flex-1 text-right">{f.home_name}</span>
                  <span className="text-sm font-semibold text-muted">v</span>
                  <span className="flex-1">{f.away_name}</span>
                  <span className="rounded-sm bg-accent px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-ink">
                    Watch live
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {nextUp.length > 0 && (
        <div className="mt-12">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
            Up next
          </h2>
          <ul className="mt-4 border-t border-ink/20">
            {nextUp.map((f) => (
              <li
                key={f.match_id}
                className="flex items-center gap-3 border-b border-line py-3 font-medium"
              >
                <span className="w-32 shrink-0 text-xs font-semibold uppercase tracking-wider text-muted">
                  {formatKick(f.scheduled_at) ?? "Time TBA"}
                </span>
                <span className="flex-1 text-right">{f.home_name}</span>
                <span className="text-sm font-semibold text-muted">v</span>
                <span className="flex-1">{f.away_name}</span>
                {f.group_label && (
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Group {f.group_label}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {standingTables.length > 0 && (
        <div className="mt-12">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
            Standings
          </h2>
          <div className="mt-4 space-y-8">
            {standingTables.map((table) => (
              <div key={table.label ?? "all"}>
                {table.label && (
                  <h3 className="font-display text-xl font-extrabold uppercase tracking-wide">
                    {table.label}
                  </h3>
                )}
                <div className={table.label ? "mt-2" : ""}>
                  <StandingsView sport={t.sport} rows={table.rows} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {recentResults.length > 0 && (
        <div className="mt-12">
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
              Latest results
            </h2>
            <Link
              href={`/t/${slug}/results`}
              className="text-sm font-semibold underline"
            >
              All results
            </Link>
          </div>
          <ul className="mt-4 border-t border-ink/20">
            {recentResults.map((r) => (
              <li
                key={`${r.round}.${r.match_no}`}
                className="grid gap-1 border-b border-line py-3 sm:grid-cols-[8rem_1fr_14rem] sm:items-center sm:gap-4"
              >
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  {r.round_label}
                  {r.motm_name ? ` · MoM: ${r.motm_name}` : ""}
                </span>
                <span className="flex items-center gap-3 font-medium">
                  <span className="flex-1 text-right">{r.home_name}</span>
                  <span className="text-sm font-semibold text-muted">v</span>
                  <span className="flex-1">{r.away_name}</span>
                </span>
                <span className="font-display text-lg font-extrabold tabular-nums">
                  {resultText(t.sport, {
                    outcome: r.outcome,
                    decided_by: r.decided_by,
                    home_score: r.home_score,
                    away_score: r.away_score,
                    details: r.details,
                  })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {fixtures.length === 0 && results.length === 0 && (
        <p className="mt-10 border border-line bg-surface p-5 text-sm text-muted">
          Fixtures have not been published yet. Check back soon.
        </p>
      )}

      <section
        aria-labelledby="share"
        className="mt-10 border border-line bg-surface p-5"
      >
        <h2
          id="share"
          className="text-xs font-semibold uppercase tracking-widest text-muted"
        >
          Share this tournament
        </h2>
        <div className="mt-4">
          <QrShare path={`/t/${t.slug}`} title={t.name} fileSlug={t.slug} />
        </div>
      </section>
    </section>
  );
}
