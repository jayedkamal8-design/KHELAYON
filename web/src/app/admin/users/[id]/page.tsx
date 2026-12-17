import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { UUID_PATTERN } from "@/lib/formState";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Loading } from "@/components/Loading";
import { UserManageActions } from "./UserManageActions";

type Detail = {
  user_id: string;
  email: string;
  created_at: string;
  display_name: string | null;
  suspended_at: string | null;
  suspended_reason: string | null;
  entitlements: {
    plan: string;
    plan_name: string;
    source: string;
    is_premium: boolean;
    expires_at: string | null;
    is_suspended: boolean;
  };
  organizations: { id: string; name: string; type: string }[] | null;
  tournaments: { id: string; name: string; sport: string; status: string; start_date: string | null }[] | null;
  subscriptions: {
    id: string;
    plan_code: string;
    status: string;
    starts_at: string;
    ends_at: string | null;
    granted_by_admin: boolean;
    granted_reason: string | null;
  }[] | null;
  recent_activity: { action: string; entity_type: string | null; entity_id: string | null; created_at: string }[] | null;
};

async function UserDetail({ userId }: { userId: string }) {
  const supabase = await createClient();
  const { data: planData } = await supabase.from("plans").select("code, name").order("sort_order");
  const { data, error } = await supabase.rpc("admin_user_detail", { p_user: userId });
  if (error || !data) {
    return (
      <p className="border border-line bg-surface p-5 text-sm text-danger">
        The user could not be loaded: {error?.message ?? "unknown error"}.
      </p>
    );
  }
  const d = data as Detail;
  const ent = d.entitlements;

  return (
    <div className="space-y-8">
      <section className="border border-line bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-semibold">{d.display_name || "Unnamed account"}</p>
            <p className="text-sm text-ink-2">{d.email}</p>
            <p className="mt-1 text-xs text-muted">User ID: {d.user_id}</p>
            <p className="text-xs text-muted">Joined {d.created_at.slice(0, 10)}</p>
            {d.suspended_at && (
              <p className="mt-2 border border-danger px-2 py-1 text-xs font-semibold text-danger">
                Suspended {d.suspended_at.slice(0, 10)}
                {d.suspended_reason ? ` — ${d.suspended_reason}` : ""}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="border border-accent px-2 py-1 text-xs font-bold uppercase">
              {ent.plan_name} · {ent.source}
            </p>
            <p className="mt-1 text-xs text-muted">
              {ent.is_premium
                ? ent.expires_at
                  ? `Premium until ${ent.expires_at.slice(0, 10)}`
                  : "Premium (no expiry)"
                : "Free plan"}
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section>
          <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
            Organizations
          </h2>
          {(d.organizations ?? []).length === 0 ? (
            <p className="mt-2 border border-line bg-surface p-4 text-sm text-ink-2">None.</p>
          ) : (
            <ul className="mt-2 divide-y divide-line border border-line bg-surface">
              {(d.organizations ?? []).map((o) => (
                <li key={o.id} className="px-4 py-2.5 text-sm">
                  {o.name} <span className="text-muted">· {o.type}</span>
                </li>
              ))}
            </ul>
          )}

          <h2 className="mt-6 text-xs font-semibold uppercase tracking-widest text-muted">
            Tournaments
          </h2>
          {(d.tournaments ?? []).length === 0 ? (
            <p className="mt-2 border border-line bg-surface p-4 text-sm text-ink-2">None.</p>
          ) : (
            <ul className="mt-2 divide-y divide-line border border-line bg-surface">
              {(d.tournaments ?? []).map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span>
                    {t.name} <span className="text-muted">· {t.sport}</span>
                  </span>
                  <Link
                    href={`/admin/tournaments?q=${encodeURIComponent(t.name)}`}
                    className="text-xs font-semibold underline"
                  >
                    {t.status}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
            Subscription history
          </h2>
          {(d.subscriptions ?? []).length === 0 ? (
            <p className="mt-2 border border-line bg-surface p-4 text-sm text-ink-2">
              No subscription records — this account is on its free plan.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-line border border-line bg-surface">
              {(d.subscriptions ?? []).map((s) => (
                <li key={s.id} className="px-4 py-2.5 text-sm">
                  <p className="font-semibold">
                    {s.plan_code.replace(/_/g, " ")} · {s.status}
                    {s.granted_by_admin && <span className="ml-2 text-xs text-muted">admin grant</span>}
                  </p>
                  <p className="text-xs text-muted">
                    {s.starts_at.slice(0, 10)}
                    {s.ends_at ? ` → ${s.ends_at.slice(0, 10)}` : " → no expiry"}
                    {s.granted_reason ? ` · ${s.granted_reason}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <h2 className="mt-6 text-xs font-semibold uppercase tracking-widest text-muted">
            Recent activity
          </h2>
          {(d.recent_activity ?? []).length === 0 ? (
            <p className="mt-2 border border-line bg-surface p-4 text-sm text-ink-2">
              Nothing recorded yet.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-line border border-line bg-surface">
              {(d.recent_activity ?? []).map((a, i) => (
                <li key={i} className="px-4 py-2 text-sm">
                  <span className="font-mono text-xs">{a.action}</span>
                  <span className="ml-2 text-xs text-muted">{a.created_at.slice(0, 16).replace("T", " ")}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <UserManageActions
        userId={d.user_id}
        isSuspended={d.entitlements.is_suspended}
        plans={(planData ?? []).map((p) => ({ code: p.code as string, name: p.name as string }))}
      />
    </div>
  );
}

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: "Users", href: "/admin/users" }, { label: "Account" }]}
        title="Account"
        description="Profile, organizations, tournaments, subscription history and moderation controls."
      />
      <Suspense fallback={<Loading />}>
        <UserDetail userId={id} />
      </Suspense>
    </div>
  );
}
