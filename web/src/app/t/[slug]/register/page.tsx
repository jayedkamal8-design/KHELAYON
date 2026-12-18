import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListSkeleton } from "@/components/Skeleton";
import { ButtonLink } from "@/components/Button";
import { RegistrationPanel } from "@/components/RegistrationPanel";
import { createClient } from "@/lib/supabase/server";
// Auth-dependent tree: Supabase Auth session loading must happen per
// request, never during prerendering (Next 16 Cache Components: Date.now()
// inside the auth session loader is an unstable value at prerender time).
export const instant = false;

import { SLUG_RE } from "@/lib/publicTournament";
import {
  TOURNAMENT_COLUMNS,
  formatDate,
  type Tournament,
} from "@/lib/tournamentMeta";
import {
  computeRegistrationState,
  registrationAction,
} from "@/lib/registration";
import { RegisterForm } from "./RegisterForm";
import { Logo } from "@/components/Logo";

export const metadata: Metadata = {
  title: "Register — KHELAYON",
};

export default function RegisterPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-5 py-12">
          <ListSkeleton rows={4} />
        </div>
      }
    >
      <RegisterContent params={params} />
    </Suspense>
  );
}

async function RegisterContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!SLUG_RE.test(slug) || slug.length > 80) notFound();

  const supabase = await createClient();
  const { data } = await supabase
    .from("tournaments")
    .select(TOURNAMENT_COLUMNS)
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (!data) notFound();
  const t = data as unknown as Tournament;

  let registered = 0;
  const { data: countData, error: countError } = await supabase.rpc(
    "public_entry_count",
    { p_tournament: t.id }
  );
  if (!countError && typeof countData === "number") registered = countData;

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
  }).format(new Date());
  const registration = {
    state: computeRegistrationState({
      today,
      nowIso: new Date().toISOString(),
      deadline: t.registration_deadline,
      opensAt: t.registration_opens_at,
      maxEntries: t.max_entries,
      registered,
    }),
    registered,
    maxEntries: t.max_entries,
    deadline: t.registration_deadline,
    opensAt: t.registration_opens_at,
  };
  const action = registrationAction(registration.state);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main className="mx-auto max-w-6xl px-5 py-10">
      <Link href="/" aria-label="Khelayon home" className="inline-block">
        <Logo />
      </Link>
      <p className="mt-8 text-xs font-semibold uppercase tracking-widest text-muted">
        <Link href={`/t/${slug}`} className="underline">
          {t.name}
        </Link>{" "}
        · Registration
      </p>
      <h1 className="mt-2 font-display text-4xl font-black uppercase leading-none tracking-tight sm:text-5xl">
        {registration.state === "full" ? "Join the waitlist" : "Register"}
      </h1>

      <RegistrationPanel
        slug={t.slug}
        participantType={t.participant_type}
        entryFee={t.entry_fee}
        entryFeeCurrency={t.entry_fee_currency}
        entryFeeNotes={t.entry_fee_notes}
        registration={registration}
      />

      <div className="mt-8 max-w-md">
        {!action && (
          <div className="border border-line bg-surface p-6">
            <p className="text-sm text-ink-2">
              {registration.state === "closed"
                ? "Registration for this tournament has closed. Contact the organizer for late entries."
                : registration.state === "not_yet_open"
                  ? `Registration opens ${registration.opensAt ? formatDate(registration.opensAt.slice(0, 10)) : "soon"}. Please check back.`
                  : "Registration is unavailable."}
            </p>
            <ButtonLink href={`/t/${slug}`} variant="secondary" className="mt-4">
              Back to the tournament
            </ButtonLink>
          </div>
        )}

        {action && !user && (
          <div className="border border-line bg-surface p-6">
            <h2 className="font-display text-2xl font-extrabold uppercase">
              Sign in to register
            </h2>
            <p className="mt-2 text-sm text-ink-2">
              Registration is linked to your account so organizers can verify
              entries and you can come back to your registration anytime. Use
              Google or an email sign-in link — it takes less than a minute.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <ButtonLink
                href={`/login?next=/t/${encodeURIComponent(slug)}/register`}
                variant="accent"
              >
                Sign in to continue
              </ButtonLink>
              <ButtonLink href={`/t/${slug}`} variant="secondary">
                Back to the tournament
              </ButtonLink>
            </div>
          </div>
        )}

        {action && user && (
          <>
            {action === "waitlist" && (
              <p className="mb-2 text-sm text-ink-2">
                All spots are taken — your registration will join the{" "}
                <span className="font-semibold text-ink">waitlist</span> and
                the organizer can approve it when a spot frees up.
              </p>
            )}
            <div className="border border-line bg-surface p-6">
              <RegisterForm
                tournamentId={t.id}
                slug={t.slug}
                participantType={t.participant_type}
                accountEmail={user.email ?? "your account"}
                waitlist={action === "waitlist"}
              />
            </div>
            <p className="mt-4">
              <Link href={`/t/${slug}`} className="text-sm text-muted underline">
                Back to the tournament
              </Link>
            </p>
          </>
        )}
      </div>
    </main>
  );
}
