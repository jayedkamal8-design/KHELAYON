import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Loading } from "@/components/Loading";
import { PlanEditor } from "./PlanEditor";
import { PromoControls } from "./PromoControls";
import { currentServerTime } from "@/lib/clock";

type PlanRow = {
  code: string;
  name: string;
  tagline: string;
  price_monthly: number;
  price_yearly: number;
  currency: string;
  audience: string;
  limits: Record<string, unknown>;
  features: Record<string, unknown>;
  is_active: boolean;
};

type SubRow = {
  id: string;
  owner_user_id: string | null;
  plan_code: string;
  status: string;
  starts_at: string;
  ends_at: string | null;
  granted_by_admin: boolean;
  granted_reason: string | null;
};

async function PricingAdmin() {
  const supabase = await createClient();
  const { data: plans, error: planError } = await supabase
    .from("plans")
    .select("*")
    .order("sort_order");
  const { data: promo, error: promoError } = await supabase
    .from("platform_promo")
    .select("*")
    .eq("id", true)
    .maybeSingle();
  const { data: expiring, error: expError } = await supabase
    .from("subscriptions")
    .select("id, owner_user_id, plan_code, status, starts_at, ends_at, granted_by_admin, granted_reason")
    .not("ends_at", "is", null)
    .lte("ends_at", new Date(currentServerTime() + 30 * 24 * 3600 * 1000).toISOString())
    .in("status", ["active", "trialing"])
    .order("ends_at", { ascending: true })
    .limit(25);
  const { data: recent, error: recentError } = await supabase
    .from("subscriptions")
    .select("id, owner_user_id, plan_code, status, starts_at, ends_at, granted_by_admin, granted_reason")
    .order("created_at", { ascending: false })
    .limit(25);

  if (planError || promoError) {
    return (
      <p className="border border-line bg-surface p-5 text-sm text-danger">
        Pricing configuration could not be loaded: {planError?.message ?? promoError?.message}.
      </p>
    );
  }

  const subTable = (rows: SubRow[] | null, empty: string) =>
    (rows ?? []).length === 0 ? (
      <p className="border border-line bg-surface p-4 text-sm text-ink-2">{empty}</p>
    ) : (
      <div className="overflow-x-auto border border-line bg-surface">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-xs uppercase tracking-widest text-muted">
              <th className="px-4 py-2.5 font-semibold">User</th>
              <th className="px-4 py-2.5 font-semibold">Plan</th>
              <th className="px-4 py-2.5 font-semibold">Status</th>
              <th className="px-4 py-2.5 font-semibold">Window</th>
              <th className="px-4 py-2.5 font-semibold">Source</th>
            </tr>
          </thead>
          <tbody>
            {(rows ?? []).map((s) => (
              <tr key={s.id} className="border-b border-line last:border-0">
                <td className="px-4 py-2.5 text-xs">{s.owner_user_id ?? "—"}</td>
                <td className="px-4 py-2.5">{s.plan_code.replace(/_/g, " ")}</td>
                <td className="px-4 py-2.5">{s.status}</td>
                <td className="px-4 py-2.5 text-ink-2">
                  {s.starts_at.slice(0, 10)} → {s.ends_at ? s.ends_at.slice(0, 10) : "no expiry"}
                </td>
                <td className="px-4 py-2.5 text-xs text-muted">
                  {s.granted_by_admin ? `admin${s.granted_reason ? `: ${s.granted_reason}` : ""}` : "standard"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

  return (
    <div className="space-y-8">
      {promo && <PromoControls promo={promo} />}

      <section>
        <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">Plans</h2>
        <p className="mt-1 text-sm text-ink-2">
          Prices, limits and feature flags are database configuration — change them
          here, never in code. Every save is validated and logged with before/after.
        </p>
        <div className="mt-4 space-y-4">
          {(plans ?? []).map((p) => (
            <PlanEditor key={p.code} plan={p as unknown as PlanRow} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
          Expiring in the next 30 days
        </h2>
        <div className="mt-3">{subTable((expiring ?? []) as SubRow[], "Nothing is expiring in the next 30 days.")}</div>
        {expError && <p className="mt-2 text-sm text-danger">{expError.message}</p>}
      </section>

      <section>
        <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
          Subscription history (latest 25)
        </h2>
        <div className="mt-3">{subTable((recent ?? []) as SubRow[], "No subscription records yet.")}</div>
        {recentError && <p className="mt-2 text-sm text-danger">{recentError.message}</p>}
      </section>
    </div>
  );
}

export default function AdminPricingPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Commerce"
        title="Pricing & plans"
        description="Configure plans and the global launch promotion. Complimentary Premium and extensions are granted from a user's page."
      />
      <Suspense fallback={<Loading />}>
        <PricingAdmin />
      </Suspense>
    </div>
  );
}
