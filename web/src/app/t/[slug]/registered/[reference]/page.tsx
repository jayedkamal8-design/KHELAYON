import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListSkeleton } from "@/components/Skeleton";
import { Logo } from "@/components/Logo";
import { ButtonLink } from "@/components/Button";
import { ShareButton } from "@/components/ShareButton";
import { EntryStatusChip } from "@/components/dashboard/EntryChips";
import { createPublicClient as createClient } from "@/lib/supabase/public";
import { SLUG_RE } from "@/lib/publicTournament";
import { formatDate, formatFee, participantLabel } from "@/lib/tournamentMeta";
import { methodLabel } from "@/lib/entryMeta";
import { TeamLogo } from "@/components/TeamLogo";
import { supabaseLoadError } from "@/lib/logSupabaseError";

export const metadata: Metadata = {
  title: "Registration confirmed — KHELAYON",
};

type PaymentMethodConfig = {
  method: string;
  number: string;
  account_type?: string | null;
  instructions?: string | null;
};

const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  personal: "Personal",
  merchant: "Merchant",
  agent: "Agent",
};

type RegistrationPayload = {
  reference: string;
  status: string;
  kind: string;
  display_name: string;
  team_logo: string | null;
  registered_at: string;
  tournament: {
    name: string;
    slug: string;
    participant_type: string;
    entry_fee: number | string | null;
    entry_fee_currency: string;
    entry_fee_notes: string | null;
    payment_methods: PaymentMethodConfig[] | null;
    payment_required_before_approval: boolean | null;
  };
};

export default function ConfirmationPage({
  params,
}: {
  params: Promise<{ slug: string; reference: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-5 py-12">
          <ListSkeleton rows={3} />
        </div>
      }
    >
      <Confirmation params={params} />
    </Suspense>
  );
}

async function Confirmation({
  params,
}: {
  params: Promise<{ slug: string; reference: string }>;
}) {
  const { slug, reference } = await params;
  if (!SLUG_RE.test(slug) || slug.length > 80) notFound();
  if (!/^KH-[A-Z0-9]{8}$/.test(reference)) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_registration", {
    p_reference: reference,
  });
  if (error) throw supabaseLoadError("public.registration.heregistration", error, "Could not load the registration");
  const reg = (data ?? null) as RegistrationPayload | null;
  if (!reg || reg.tournament.slug !== slug) notFound();

  const waitlist = reg.status === "waitlisted";
  const fee = reg.tournament.entry_fee;
  const hasFee = fee !== null && fee !== "" && Number(fee) > 0;
  const payMethods = Array.isArray(reg.tournament.payment_methods)
    ? reg.tournament.payment_methods.filter(
        (m) => m && typeof m === "object" && typeof m.method === "string" && typeof m.number === "string" && m.number.trim() !== ""
      )
    : [];

  return (
    <main className="mx-auto max-w-6xl px-5 py-10">
      <Link href="/" aria-label="Khelayon home" className="inline-block">
        <Logo />
      </Link>
      <div className="mt-8 max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">
          <Link href={`/t/${slug}`} className="underline">
            {reg.tournament.name}
          </Link>{" "}
          · Registration
        </p>
        <h1 className="mt-2 font-display text-4xl font-black uppercase leading-none tracking-tight sm:text-5xl">
          {waitlist ? "You're on the waitlist" : "You're registered"}
        </h1>
        <p className="mt-3 text-ink-2">
          {waitlist
            ? "Your registration is saved and waiting for a spot. The organizer will approve it if a place frees up — check this page for your status."
            : "Your registration has been received. The organizer will review it — check this page for your status."}
        </p>

        <div className="mt-6 border border-ink/20 bg-surface">
          <div className="border-b border-line px-5 py-4">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted">
              Registration reference — save this
            </p>
            <p className="mt-1 font-display text-3xl font-black tracking-[0.15em]">
              {reg.reference}
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-4 px-5 py-4 sm:grid-cols-3">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-widest text-muted">
                Registered as
              </dt>
              <dd className="mt-0.5 flex items-center gap-2.5 text-sm font-medium">
                <TeamLogo url={reg.team_logo} name={reg.display_name} size={28} className="h-7 w-7" />
                {reg.display_name}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-widest text-muted">
                Participants
              </dt>
              <dd className="mt-0.5 text-sm font-medium">
                {participantLabel(reg.tournament.participant_type)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-widest text-muted">
                Status
              </dt>
              <dd className="mt-1">
                <EntryStatusChip status={reg.status} />
              </dd>
            </div>
          </dl>
        </div>

        <section aria-labelledby="payment" className="mt-6 border border-line p-5">
          <h2 id="payment" className="text-xs font-semibold uppercase tracking-widest text-muted">
            Entry fee and payment
          </h2>
          <p className="mt-2 text-lg font-semibold">
            {hasFee
              ? `Registration fee: ${formatFee(fee, reg.tournament.entry_fee_currency)}`
              : "Free — no payment is required"}
          </p>

          {!hasFee && (
            <p className="mt-1 text-sm text-ink-2">
              This tournament is free. You do not need to pay anything.
            </p>
          )}

          {hasFee && payMethods.length > 0 && (
            <>
              <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-muted">
                Payment instructions
              </p>
              <ul className="mt-2 space-y-3">
                {payMethods.map((m, i) => (
                  <li key={i} className="border border-line bg-surface px-4 py-3 text-sm">
                    <p>
                      <span className="text-muted">Method:</span>{" "}
                      <span className="font-semibold text-ink">{methodLabel(m.method)}</span>
                    </p>
                    {m.account_type && (
                      <p className="mt-1">
                        <span className="text-muted">Account type:</span>{" "}
                        <span className="font-semibold text-ink">
                          {ACCOUNT_TYPE_LABELS[m.account_type] ?? m.account_type}
                        </span>
                      </p>
                    )}
                    <p className="mt-1">
                      <span className="text-muted">Number:</span>{" "}
                      <span className="font-semibold tracking-wide text-ink">{m.number}</span>
                    </p>
                    <p className="mt-1">
                      <span className="text-muted">Amount:</span>{" "}
                      <span className="font-semibold text-ink">
                        {formatFee(fee, reg.tournament.entry_fee_currency)}
                      </span>
                    </p>
                    {m.instructions && (
                      <p className="mt-1 text-ink-2">
                        <span className="text-muted">Instructions:</span> {m.instructions}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}

          {hasFee && payMethods.length === 0 && (
            <p className="mt-2 text-sm text-ink-2">
              Payment instructions have not been provided by the organizer yet.
            </p>
          )}

          {reg.tournament.entry_fee_notes && (
            <p className="mt-3 text-sm text-ink-2">{reg.tournament.entry_fee_notes}</p>
          )}

          {hasFee && (
            <p className="mt-3 text-sm text-ink-2">
              <span className="font-semibold text-ink">Reminder:</span> follow the
              organizer&apos;s payment instructions above. Payment is tracked{" "}
              <span className="font-semibold text-ink">manually by the organizer</span>{" "}
              and is not processed by KHELAYON.
              {reg.tournament.payment_required_before_approval
                ? " Payment is required before your registration is approved."
                : ""}
            </p>
          )}

          <p className="mt-3 text-xs text-muted">
            Registered on {formatDate(reg.registered_at.slice(0, 10))}.
          </p>
        </section>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <ButtonLink href={`/t/${slug}`} variant="accent">
            Back to the tournament
          </ButtonLink>
          <ShareButton title={reg.tournament.name} />
        </div>
      </div>
    </main>
  );
}
