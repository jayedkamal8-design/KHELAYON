import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getWorkspaces } from "@/lib/tournaments";
import { UUID_PATTERN } from "@/lib/formState";
import { ButtonLink } from "@/components/Button";
import { PublishControls } from "./PublishControls";
import { Loading } from "@/components/Loading";
import { TournamentBanner } from "@/components/public/TournamentBanner";
import { QrShare } from "@/components/QrShare";
import {
  TOURNAMENT_COLUMNS,
  formatDate,
  formatFee,
  formatInfo,
  participantLabel,
  sportInfo,
  type Tournament,
} from "@/lib/tournamentMeta";
import { supabaseLoadError } from "@/lib/logSupabaseError";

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

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const supabase = await createClient();
  const workspaces = await getWorkspaces(supabase);

  // Only tournaments in the user's own workspaces. Published tournaments of
  // other organizers are publicly readable, so this filter is required.
  const { data, error } = await supabase
    .from("tournaments")
    .select(TOURNAMENT_COLUMNS)
    .eq("id", id)
    .in(
      "organization_id",
      workspaces.map((w) => w.id)
    )
    .maybeSingle();

  if (error) throw supabaseLoadError("dashboard.tournament.loadtournament", error, "Could not load tournament");
  if (!data) notFound();
  const t = data as unknown as Tournament;
  const sport = sportInfo(t.sport);

  const { data: entryRows } = await supabase
    .from("entries")
    .select("status")
    .eq("tournament_id", t.id);
  const entryStatuses = ((entryRows ?? []) as { status: string }[]).map((r) => r.status);
  const awaitingReview = entryStatuses.filter(
    (x) => x === "submitted" || x === "awaiting_review"
  ).length;
  const { data: matchRows } = await supabase
    .from("matches")
    .select("status")
    .eq("tournament_id", t.id);
  const matchStatuses = ((matchRows ?? []) as { status: string }[]).map((r) => r.status);
  const matchCount = matchStatuses.length;
  const completedCount = matchStatuses.filter((x) => x === "completed").length;
  const waitingCount = matchStatuses.filter((x) => x === "awaiting_confirmation").length;
  const approvedCount = entryStatuses.filter((x) => x === "approved").length;

  return (
    <div className="space-y-10">
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <span aria-hidden className={`h-2.5 w-2.5 ${sport?.dot ?? "bg-muted"}`} />
        {sport?.label ?? t.sport}
        {t.format && (
          <>
            <span aria-hidden>·</span>
            {formatInfo(t.format)?.label ?? t.format}
          </>
        )}
        {t.start_date && (
          <>
            <span aria-hidden>·</span>
            {formatDate(t.start_date)}
            {t.end_date ? ` → ${formatDate(t.end_date)}` : ""}
          </>
        )}
      </p>

      <TournamentBanner
        t={{ ...t, organizerName: workspaces.find((w) => w.id === t.organization_id)?.name ?? null }}
      />

      {t.description && (
        <p className="max-w-2xl whitespace-pre-line text-ink-2">{t.description}</p>
      )}

      <PublishControls key={t.status} id={t.id} status={t.status} slug={t.slug} />

      <section aria-labelledby="registrations" className="border border-line bg-surface p-5">
        <h2 id="registrations" className="font-semibold">
          Registrations
        </h2>
        <p className="mt-1 text-sm text-ink-2">
          {entryStatuses.length === 0
            ? "No entries yet."
            : `${entryStatuses.length} ${entryStatuses.length === 1 ? "entry" : "entries"}, ${awaitingReview} awaiting review.`}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <ButtonLink href={`/dashboard/tournaments/${t.id}/entries`} variant="primary">
            Manage entries
          </ButtonLink>
          <ButtonLink href={`/dashboard/tournaments/${t.id}/entries/new`} variant="secondary">
            Add entry
          </ButtonLink>
          <ButtonLink href={`/dashboard/tournaments/${t.id}/scorekeepers`} variant="secondary">
            Scorekeepers
          </ButtonLink>
        </div>
      </section>

      <section aria-labelledby="fixtures" className="border border-line bg-surface p-5">
        <h2 id="fixtures" className="font-semibold">
          Fixtures
        </h2>
        <p className="mt-1 text-sm text-ink-2">
          {(matchCount ?? 0) > 0
            ? `${matchCount} matches saved.`
            : approvedCount < 2
              ? "Approve at least 2 entries to generate fixtures."
              : `Not generated yet. ${approvedCount} approved entries are ready.`}
        </p>
        <div className="mt-4">
          <ButtonLink
            href={`/dashboard/tournaments/${t.id}/fixtures`}
            variant={(matchCount ?? 0) > 0 ? "secondary" : "primary"}
          >
            {(matchCount ?? 0) > 0 ? "View fixtures" : "Generate fixtures"}
          </ButtonLink>
        </div>
      </section>

      {matchCount > 0 && (
        <section aria-labelledby="results" className="border border-line bg-surface p-5">
          <h2 id="results" className="font-semibold">
            Results
          </h2>
          <p className="mt-1 text-sm text-ink-2">
            {completedCount} of {matchCount} matches confirmed
            {waitingCount > 0 ? `, ${waitingCount} waiting for confirmation` : ""}.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <ButtonLink href={`/dashboard/tournaments/${t.id}/fixtures`} variant="primary">
              Enter results
            </ButtonLink>
            {t.format === "round_robin" && (
              <ButtonLink href={`/dashboard/tournaments/${t.id}/standings`} variant="secondary">
                Standings
              </ButtonLink>
            )}
          </div>
        </section>
      )}

      <section aria-labelledby="details">
        <h2
          id="details"
          className="text-xs font-semibold uppercase tracking-widest text-muted"
        >
          Details
        </h2>
        <dl className="mt-2 grid border-t border-ink/20 sm:grid-cols-2 sm:gap-x-10">
          <Fact label="Competition format" value={formatInfo(t.format)?.label ?? t.format} />
          <Fact label="Participants" value={participantLabel(t.participant_type)} />
          <Fact label="Starts" value={formatDate(t.start_date)} />
          <Fact label="Ends" value={formatDate(t.end_date)} />
          <Fact label="Registration closes" value={formatDate(t.registration_deadline)} />
          <Fact label="Entry fee" value={formatFee(t.entry_fee, t.entry_fee_currency)} />
          <Fact label="Fee notes" value={t.entry_fee_notes ?? "Not set"} />
          <Fact label="Venue" value={t.venue_notes ?? "Not set"} />
        </dl>
      </section>

      <section aria-labelledby="share" className="border border-line bg-surface p-5">
        <h2 id="share" className="font-semibold">
          Share &amp; QR code
        </h2>
        {t.status === "published" ? (
          <>
            <p className="mt-1 text-sm text-ink-2">
              Share the public page so participants can find the tournament and
              register online.
            </p>
            <div className="mt-4">
              <QrShare slug={t.slug} title={t.name} />
            </div>
          </>
        ) : (
          <p className="mt-1 text-sm text-muted">
            Publish the tournament to get its shareable link and QR code.
          </p>
        )}
        <p className="mt-4 text-xs text-muted">
          Sport, competition format and participant type cannot be changed
          after creation because fixtures depend on them.
        </p>
      </section>
    </div>
  );
}

export default function TournamentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <Detail params={params} />
    </Suspense>
  );
}
