import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Loading } from "@/components/Loading";
import { inputClass } from "@/components/dashboard/FormField";
import { supabaseLoadError } from "@/lib/logSupabaseError";

type OrgRow = {
  organization_id: string;
  name: string;
  type: string;
  owner_email: string;
  member_count: number;
  tournament_count: number;
  created_at: string;
};

const PAGE_SIZE = 20;

async function OrgList({ query, page }: { query: string; page: number }) {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_organizations", {
    p_query: query,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  if (error) throw supabaseLoadError("admin.organizations.dorganizations", error, "Could not load organizations");
  const rows = (data ?? []) as OrgRow[];

  return (
    <div className="overflow-x-auto border border-line bg-surface">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs uppercase tracking-widest text-muted">
            <th className="px-3 py-2">Organization</th>
            <th className="px-3 py-2">Type</th>
            <th className="px-3 py-2">Owner</th>
            <th className="px-3 py-2 text-right">Members</th>
            <th className="px-3 py-2 text-right">Tournaments</th>
            <th className="px-3 py-2">Created</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={6} className="px-3 py-6 text-center text-muted">
                No organizations match.
              </td>
            </tr>
          )}
          {rows.map((o) => (
            <tr key={o.organization_id} className="border-b border-line last:border-0">
              <td className="px-3 py-2 font-semibold">{o.name}</td>
              <td className="px-3 py-2 text-muted">{o.type}</td>
              <td className="px-3 py-2">{o.owner_email}</td>
              <td className="px-3 py-2 text-right">{o.member_count}</td>
              <td className="px-3 py-2 text-right">{o.tournament_count}</td>
              <td className="px-3 py-2 text-muted">{new Date(o.created_at).toLocaleDateString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function AdminOrganizationsPage({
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
        title="All organizations"
        description="Workspaces and clubs with their owners and usage."
      />
      <form className="flex gap-2" action="/admin/organizations" method="get">
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Search name or owner email…"
          className={inputClass}
        />
        <button type="submit" className="rounded-full bg-ink px-5 py-2 text-sm font-semibold text-canvas">
          Search
        </button>
      </form>
      <Suspense fallback={<Loading />}>
        <OrgList query={query} page={page} />
      </Suspense>
    </div>
  );
}
