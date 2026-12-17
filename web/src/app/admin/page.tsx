import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Loading } from "@/components/Loading";

type Stats = {
  users: number;
  new_7d: number;
  new_30d: number;
  organizers: number;
  players: number;
  tournaments_published: number;
  tournaments_completed: number;
  tournaments_active: number;
  tournaments_draft: number;
  promo_active: boolean;
  premium_users: number;
  active_subscriptions: number;
  trial_users: number;
  expired_subscriptions: number;
  revenue_recorded: number;
  payments_count: number;
};

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="border border-line bg-surface p-4">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted">{label}</p>
      <p className="mt-1 font-display text-3xl font-black leading-none">{value}</p>
      {hint ? <p className="mt-1 text-xs text-ink-2">{hint}</p> : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">{title}</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}

async function AdminOverview() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_platform_stats");
  if (error || !data) {
    return (
      <p className="border border-line bg-surface p-5 text-sm text-danger">
        The platform statistics could not be loaded: {error?.message ?? "unknown error"}.
      </p>
    );
  }
  const s = data as Stats;
  const fmt = (n: number) => n.toLocaleString("en-US");
  const money = (n: number) =>
    `৳${n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

  return (
    <div>
      {s.promo_active && (
        <div className="border border-accent bg-accent/10 p-4">
          <p className="font-semibold">
            The global launch promotion is ACTIVE — every account currently has Premium.
          </p>
          <p className="mt-1 text-sm text-ink-2">
            Manage or end it in{" "}
            <Link href="/admin/pricing" className="underline">
              Pricing &amp; plans
            </Link>
            .
          </p>
        </div>
      )}

      <Section title="People">
        <Tile label="Registered users" value={fmt(s.users)} />
        <Tile label="New (7 days)" value={fmt(s.new_7d)} hint={`${fmt(s.new_30d)} in the last 30 days`} />
        <Tile label="Organizers" value={fmt(s.organizers)} hint="users who created tournaments" />
        <Tile label="Players" value={fmt(s.players)} hint="participant records" />
        <Tile label="Premium users" value={fmt(s.premium_users)} />
        <Tile
          label="Free users"
          value={fmt(Math.max(s.users - s.premium_users, 0))}
        />
      </Section>

      <Section title="Tournaments">
        <Tile label="Active now" value={fmt(s.tournaments_active)} hint="published, within dates" />
        <Tile label="Published" value={fmt(s.tournaments_published)} />
        <Tile label="Completed" value={fmt(s.tournaments_completed)} />
        <Tile label="Drafts" value={fmt(s.tournaments_draft)} />
      </Section>

      <Section title="Subscriptions & revenue">
        <Tile label="Active subscriptions" value={fmt(s.active_subscriptions)} />
        <Tile label="Trial users" value={fmt(s.trial_users)} />
        <Tile label="Expired / cancelled" value={fmt(s.expired_subscriptions)} />
        {s.payments_count > 0 ? (
          <>
            <Tile label="Recorded revenue" value={money(s.revenue_recorded)} hint="manual payment ledger" />
            <Tile label="Payment records" value={fmt(s.payments_count)} />
          </>
        ) : (
          <div className="border border-line bg-surface p-4 sm:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted">
              Revenue metrics
            </p>
            <p className="mt-1 text-sm text-ink-2">
              No real payment data yet. Metrics appear here as soon as payments are
              recorded in tournaments — no made-up numbers.
            </p>
          </div>
        )}
      </Section>
    </div>
  );
}

export default function AdminHomePage() {
  return (
    <div>
      <PageHeader
        eyebrow="Platform"
        title="Overview"
        description="Live numbers from the database. All administrative actions are logged."
      />
      <Suspense fallback={<Loading />}>
        <AdminOverview />
      </Suspense>
    </div>
  );
}
