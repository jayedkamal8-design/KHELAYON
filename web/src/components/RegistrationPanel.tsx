import { ButtonLink } from "@/components/Button";
import {
  formatDate,
  formatFee,
  participantLabel,
} from "@/lib/tournamentMeta";
import {
  CLOSING_SOON_DAYS,
  REGISTRATION_LABELS,
  registrationAction,
  stateChipClass,
  type RegistrationState,
} from "@/lib/registration";

export type RegistrationInfo = {
  state: RegistrationState;
  registered: number;
  maxEntries: number | null;
  deadline: string | null;
  opensAt: string | null;
};

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-widest text-muted">
        {label}
      </dt>
      <dd className="mt-0.5 text-sm font-medium">{value}</dd>
    </div>
  );
}

/**
 * Prominent registration block for the public tournament page: current
 * status, the facts a participant needs, and the CTA (register / waitlist /
 * disabled). Private participant information never appears here — only
 * counts and the tournament's own settings.
 */
export function RegistrationPanel({
  slug,
  participantType,
  entryFee,
  entryFeeCurrency,
  entryFeeNotes,
  registration,
}: {
  slug: string;
  participantType: string;
  entryFee: number | string | null;
  entryFeeCurrency: string;
  entryFeeNotes: string | null;
  registration: RegistrationInfo;
}) {
  const { state, registered, maxEntries, deadline, opensAt } = registration;
  const action = registrationAction(state);

  const spots =
    maxEntries !== null
      ? `${registered} of ${maxEntries} spots filled`
      : `${registered} registered`;

  return (
    <section
      aria-labelledby="registration"
      className="mt-8 border border-ink/20 bg-surface"
    >
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4">
        <h2 id="registration" className="font-display text-3xl font-black uppercase tracking-tight">
          Registration
        </h2>
        <span
          className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${stateChipClass(state)}`}
        >
          {REGISTRATION_LABELS[state]}
        </span>
      </div>

      <div className="px-5 py-4">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Fact label="Participants" value={participantLabel(participantType)} />
          <Fact
            label="Deadline"
            value={deadline ? formatDate(deadline) : "No deadline"}
          />
          <Fact label="Entry fee" value={formatFee(entryFee, entryFeeCurrency)} />
          <Fact label="Spots" value={spots} />
        </dl>

        {entryFeeNotes && (
          <p className="mt-4 text-sm text-ink-2">
            <span className="font-semibold">Fee notes:</span> {entryFeeNotes}
          </p>
        )}

        {state === "not_yet_open" && opensAt && (
          <p className="mt-4 text-sm text-ink-2">
            Registration opens on {formatDate(opensAt.slice(0, 10))}.
          </p>
        )}
        {state === "closed" && (
          <p className="mt-4 text-sm text-ink-2">
            Registration has closed. Contact the organizer for late entries.
          </p>
        )}
        {state === "full" && (
          <p className="mt-4 text-sm text-ink-2">
            All spots are taken. You can still join the waitlist — organizers
            approve waitlisted entries as spots free up.
          </p>
        )}
        {state === "closing_soon" && (
          <p className="mt-4 text-sm text-[#6b4a0c]">
            Registration closes within {CLOSING_SOON_DAYS} days
            {deadline ? ` (on ${formatDate(deadline)})` : ""}. Register soon.
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          {action ? (
            <ButtonLink
              href={`/t/${slug}/register`}
              variant="accent"
              size="lg"
            >
              {action === "waitlist" ? "Join the waitlist" : "Register now"}
            </ButtonLink>
          ) : (
            <span
              aria-disabled
              className="inline-flex cursor-not-allowed items-center border border-line px-5 py-2.5 text-sm font-semibold text-muted"
            >
              Registration unavailable
            </span>
          )}
          <p className="text-xs text-muted">
            {action
              ? "Signing in with Google or an email link is required — it keeps your registration secure."
              : ""}
          </p>
        </div>
      </div>
    </section>
  );
}
