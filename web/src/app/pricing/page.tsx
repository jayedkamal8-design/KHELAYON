import { Suspense } from "react";
import Link from "next/link";
import { createPublicClient as createClient } from "@/lib/supabase/public";
import { ButtonLink } from "@/components/Button";
import { getEntitlements, type Entitlements } from "@/lib/entitlements";
import { promoWindowLive } from "@/lib/clock";

export const metadata = {
  title: "Pricing — KHELAYON",
  description: "Simple, honest pricing for tournament organizers in Bangladesh. Players always play free.",
};

type PlanRow = {
  code: string;
  name: string;
  tagline: string;
  price_monthly: number;
  price_yearly: number;
  currency: string;
  audience: string;
  limits: Record<string, number | string>;
  features: Record<string, boolean>;
  is_active: boolean;
};

type PromoRow = {
  name: string;
  is_active: boolean;
  is_paused: boolean;
  starts_at: string | null;
  ends_at: string | null;
  duration_days: number;
};

function FeatureList({ features }: { features: Record<string, boolean> }) {
  const on = Object.entries(features).filter(([, v]) => v);
  return (
    <ul className="mt-3 space-y-1.5">
      {on.map(([k]) => (
        <li key={k} className="flex items-start gap-2 text-sm">
          <span aria-hidden className="mt-0.5 font-bold text-success">✓</span>
          <span className="capitalize">{k.replace(/_/g, " ")}</span>
        </li>
      ))}
    </ul>
  );
}

function PlanCard({
  plan,
  current,
  promoLive,
}: {
  plan: PlanRow;
  current: boolean;
  promoLive: boolean;
}) {
  const price = plan.currency === "BDT" ? `৳${Number(plan.price_monthly).toLocaleString("en-US")}` : `${plan.price_monthly}`;
  const isPlayer = plan.audience === "player";

  return (
    <div
      className={`flex flex-col border bg-surface p-6 ${
        plan.code === "organizer_pro" ? "border-accent" : "border-line"
      }`}
    >
      {plan.code === "organizer_pro" && (
        <p className="mb-2 self-start bg-accent px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest">
          Most popular
        </p>
      )}
      <h2 className="font-display text-2xl font-black uppercase">{plan.name}</h2>
      <p className="mt-1 text-sm text-ink-2">{plan.tagline}</p>
      <p className="mt-4 font-display text-4xl font-black leading-none">
        {price}
        {!isPlayer && <span className="text-sm font-semibold text-muted"> / month</span>}
      </p>
      {!isPlayer && plan.price_yearly > 0 && (
        <p className="mt-1 text-xs text-muted">
          or ৳{Number(plan.price_yearly).toLocaleString("en-US")} / year
        </p>
      )}
      <FeatureList features={plan.features} />
      <div className="mt-6 pt-2">
        {current ? (
          <p className="border border-accent px-3 py-2 text-center text-sm font-semibold">
            Your current plan
          </p>
        ) : isPlayer ? (
          <p className="text-sm text-ink-2">
            Free forever — players are never charged.
          </p>
        ) : promoLive ? (
          <p className="border border-success px-3 py-2 text-center text-sm font-semibold text-success">
            Included free during launch month
          </p>
        ) : plan.code === "organizer_free" ? (
          <ButtonLink href="/dashboard/tournaments/new" variant="secondary">
            Start free
          </ButtonLink>
        ) : (
          <p className="border border-line px-3 py-2 text-center text-sm text-ink-2">
            Online payments launch soon — until then, Premium is granted free during
            launch month
          </p>
        )}
      </div>
    </div>
  );
}

async function PricingContent() {
  const supabase = await createClient();
  const [{ data: plans, error: planError }, { data: promo }, ent] = await Promise.all([
    supabase.from("plans").select("*").eq("is_active", true).order("sort_order"),
    supabase.from("platform_promo").select("*").eq("id", true).maybeSingle(),
    getEntitlements(supabase),
  ]);

  if (planError || !plans) {
    return (
      <div className="border border-danger bg-surface p-5 text-sm">
        <p className="font-semibold text-danger">Plans could not be loaded.</p>
        <p className="mt-1 text-ink-2">
          {planError?.message ?? "Unknown error"}. If this keeps happening, the
          platform pricing tables may not be installed on this environment yet —
          the operator needs to run migrations 0026 and 0027 on the Supabase
          project.
        </p>
      </div>
    );
  }

  const p = promo as PromoRow | null;
  const promoLive = promoWindowLive(p);
  const promoEnds = promoLive && p?.ends_at ? new Date(p.ends_at) : null;

  const rows = plans as unknown as PlanRow[];
  const player = rows.filter((x) => x.audience === "player");
  const organizers = rows.filter((x) => x.audience !== "player");
  const entTyped = ent as Entitlements | null;

  return (
    <div>
      {promoLive && (
        <div className="border border-accent bg-accent/10 p-6">
          <p className="text-xs font-bold uppercase tracking-widest text-ink-2">
            Launch promotion
          </p>
          <h2 className="mt-1 font-display text-3xl font-black uppercase leading-tight">
            Every account gets Premium — free for {p?.duration_days ?? 30} days
          </h2>
          <p className="mt-2 max-w-2xl text-ink-2">
            To celebrate the new KHELAYON, every registered account — organizers and
            players — has full Premium access{" "}
            {promoEnds ? (
              <>
                until <strong>{promoEnds.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</strong>
              </>
            ) : (
              "for the launch window"
            )}
            . No card required, nothing charged afterwards, and all your tournaments
            and results stay exactly where they are when it ends.
          </p>
          <div className="mt-4">
            <ButtonLink href={entTyped ? "/dashboard" : "/login"} variant="accent">
              {entTyped ? "Open my dashboard" : "Create a free account"}
            </ButtonLink>
          </div>
        </div>
      )}

      {entTyped && (
        <p className="mt-6 border border-line bg-surface p-4 text-sm">
          You are on{" "}
          <strong>{entTyped.plan_name}</strong>
          {entTyped.source === "promo" && entTyped.expires_at && (
            <>
              {" "}
              (launch Premium until {new Date(entTyped.expires_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })})
            </>
          )}
          .{" "}
          <Link href="/dashboard" className="underline">
            Back to the dashboard
          </Link>
        </p>
      )}

      <section className="mt-10">
        <h2 className="font-display text-3xl font-black uppercase">Organizers</h2>
        <p className="mt-2 max-w-2xl text-ink-2">
          Start free, upgrade when you outgrow it. Prices in Bangladeshi Taka.
        </p>
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {organizers.map((plan) => (
            <PlanCard
              key={plan.code}
              plan={plan}
              current={entTyped?.plan === plan.code}
              promoLive={promoLive}
            />
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="font-display text-2xl font-black uppercase">Players</h2>
        <p className="mt-2 max-w-2xl text-ink-2">
          Following tournaments, registering to play and reading statistics stay free
          for everyone — always.
        </p>
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {player.map((plan) => (
            <PlanCard key={plan.code} plan={plan} current={false} promoLive={promoLive} />
          ))}
        </div>
      </section>

      <section className="mt-12 border-t border-line pt-8">
        <h2 className="font-display text-2xl font-black uppercase">Compare plans</h2>
        <div className="mt-4 overflow-x-auto border border-line bg-surface">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-widest text-muted">
                <th className="px-4 py-3 font-semibold">Feature</th>
                {rows.map((r) => (
                  <th key={r.code} className="px-4 py-3 font-semibold">
                    {r.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from(
                new Set(rows.flatMap((r) => Object.keys(r.features)))
              )
                .sort()
                .map((f) => (
                  <tr key={f} className="border-b border-line last:border-0">
                    <td className="px-4 py-2.5 capitalize">{f.replace(/_/g, " ")}</td>
                    {rows.map((r) => (
                      <td key={r.code} className="px-4 py-2.5">
                        {r.features[f] ? (
                          <span className="font-bold text-success">✓</span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              <tr className="border-t border-line bg-canvas">
                <td className="px-4 py-2.5 font-semibold">Active tournaments</td>
                {rows.map((r) => (
                  <td key={r.code} className="px-4 py-2.5">
                    {r.limits.max_active_tournaments
                      ? `up to ${r.limits.max_active_tournaments}`
                      : "—"}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <p className="mt-10 text-sm text-muted">
        Questions about the Organization plan?{" "}
        <Link href="/dashboard/settings" className="underline">
          Contact us from your profile
        </Link>
        . Payment gateway integration is coming separately — nothing is charged today.
      </p>
    </div>
  );
}

function PricingFallback() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-32 border border-line bg-surface" />
      <div className="grid gap-4 md:grid-cols-3">
        <div className="h-64 border border-line bg-surface" />
        <div className="h-64 border border-line bg-surface" />
        <div className="h-64 border border-line bg-surface" />
      </div>
    </div>
  );
}

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
          <Link href="/" className="font-display text-lg font-black uppercase tracking-widest">
            KHELAYON
          </Link>
          <nav className="flex items-center gap-4 text-sm font-semibold">
            <Link href="/explore" className="underline">
              Explore
            </Link>
            <ButtonLink href="/dashboard" variant="secondary">
              Dashboard
            </ButtonLink>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-10">
        <h1 className="font-display text-5xl font-black uppercase leading-none tracking-tight">
          Pricing
        </h1>
        <p className="mt-3 max-w-2xl text-lg text-ink-2">
          Honest prices for organizers in Bangladesh. Players always play free.
        </p>
        <Suspense fallback={<PricingFallback />}>
          <PricingContent />
        </Suspense>
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto max-w-6xl px-4 py-6 text-sm text-muted">
          <Link href="/" className="underline">
            KHELAYON
          </Link>{" "}
          — tournaments, organized.
        </div>
      </footer>
    </div>
  );
}
