import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Loading } from "@/components/Loading";
import { inputClass } from "@/components/dashboard/FormField";
import { supabaseLoadError } from "@/lib/logSupabaseError";

type SubRow = {
  subscription_id: string;
  owner_kind: string;
  owner_user_id: string | null;
  owner_organization_id: string | null;
  owner_label: string;
  plan: string;
  status: string;
  current_period_end: string | null;
  created_at: string;
};

const PAGE_SIZE = 20;

async function SubList({ query, page }: { query: string; page: number }) {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_subscriptions_list", {
    p_query: query,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  if (error) throw supabaseLoadError("admin.subscriptions.dsubscriptions", error, "Could not load subscriptions");
  const rows = (data ?? []) as SubRow[];

  return (
    <div className="overflow-x-auto border border-line bg-surface">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs uppercase tracking-widest text-muted">
            <th className="px-3 py-2">Owner</th>
            <th className="px-3 py-2">Kind</th>
            <th className="px-3 py-2">Plan</th>
            <th className="px-3 py-2">Status</th>
            <th className="px-3 py-2">Period end</th>
            <th className="px-3 py-2">Started</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={6} className="px-3 py-6 text-center text-muted">
                No subscriptions yet.
              </td>
            </tr>
          )}
          {rows.map((s) => (
            <tr key={s.subscription_id} className="border-b border-line last:border-0">
              <td className="px-3 py-2 font-semibold">{s.owner_label || "—"}</td>
              <td className="px-3 py-2 text-muted">{s.owner_kind}</td>
              <td className="px-3 py-2">{s.plan}</td>
              <td className="px-3 py-2">{s.status}</td>
              <td className="px-3 py-2 text-muted">
                {s.current_period_end ? new Date(s.current_period_end).toLocaleDateString() : "—"}
              </td>
              <td className="px-3 py-2 text-muted">{new Date(s.created_at).toLocaleDateString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function AdminSubscriptionsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const query = (sp.q ?? "").slice(0, 80);
  const page = Math.max(1, Number(sp.page) || 1);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscriptions"
        description="Every plan subscription. Grant or revoke Premium from a user's admin page."
      />
      <form className="flex gap-2" action="/admin/subscriptions" method="get">
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Search owner…"
          className={inputClass}
        />
        <button type="submit" className="rounded-full bg-ink px-5 py-2 text-sm font-semibold text-canvas">
          Search
        </button>
      </form>
      <Suspense fallback={<Loading />}>
        <SubList query={query} page={page} />
      </Suspense>
    </div>
  );
}
