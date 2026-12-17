import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Loading } from "@/components/Loading";
import { Button } from "@/components/Button";
import { inputClass } from "@/components/dashboard/FormField";

type AdminUserRow = {
  user_id: string;
  email: string;
  display_name: string;
  created_at: string;
  is_admin: boolean;
  is_suspended: boolean;
  plan: string;
  is_premium: boolean;
  subscription_status: string | null;
  org_count: number;
  tournament_count: number;
  last_activity: string | null;
};

const PAGE_SIZE = 20;

async function UsersList({ query, page, role }: { query: string; page: number; role: string }) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_users_filtered", {
    p_query: query,
    p_role: role,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  if (error) {
    return (
      <p className="border border-line bg-surface p-5 text-sm text-danger">
        Users could not be loaded: {error.message}.
      </p>
    );
  }
  const rows = (data ?? []) as AdminUserRow[];

  if (rows.length === 0) {
    return (
      <p className="border border-line bg-surface p-5 text-sm text-ink-2">
        No users match this search.
      </p>
    );
  }

  return (
    <div>
      <div className="overflow-x-auto border border-line bg-surface">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-xs uppercase tracking-widest text-muted">
              <th className="px-4 py-3 font-semibold">User</th>
              <th className="px-4 py-3 font-semibold">Plan</th>
              <th className="px-4 py-3 font-semibold">Organizations</th>
              <th className="px-4 py-3 font-semibold">Tournaments</th>
              <th className="px-4 py-3 font-semibold">Joined</th>
              <th className="px-4 py-3 font-semibold">Last activity</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.user_id} className="border-b border-line last:border-0">
                <td className="px-4 py-3">
                  <p className="font-semibold">
                    {u.display_name || "—"}
                    {u.is_admin && (
                      <span className="ml-2 border border-ink px-1.5 py-0.5 text-[10px] font-bold uppercase">
                        Admin
                      </span>
                    )}
                    {u.is_suspended && (
                      <span className="ml-2 border border-danger px-1.5 py-0.5 text-[10px] font-bold uppercase text-danger">
                        Suspended
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-ink-2">{u.email}</p>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`border px-1.5 py-0.5 text-xs font-semibold ${
                      u.is_premium ? "border-accent text-ink" : "border-line text-ink-2"
                    }`}
                  >
                    {u.plan.replace(/_/g, " ")}
                  </span>
                  {u.subscription_status && (
                    <p className="mt-1 text-xs text-muted">{u.subscription_status}</p>
                  )}
                </td>
                <td className="px-4 py-3">{u.org_count}</td>
                <td className="px-4 py-3">{u.tournament_count}</td>
                <td className="px-4 py-3 text-ink-2">{u.created_at.slice(0, 10)}</td>
                <td className="px-4 py-3 text-ink-2">
                  {u.last_activity ? u.last_activity.slice(0, 10) : "—"}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/admin/users/${u.user_id}`} className="text-sm font-semibold underline">
                    Manage
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex items-center justify-between">
        <p className="text-sm text-ink-2">
          Page {page}
          {rows.length === PAGE_SIZE ? "" : " (last page)"}
        </p>
        <div className="flex gap-2">
          {page > 1 && (
            <Link
              href={`/admin/users?q=${encodeURIComponent(query)}&role=${role}&page=${page - 1}`}
              className="border border-line px-3 py-1.5 text-sm font-semibold"
            >
              ← Previous
            </Link>
          )}
          {rows.length === PAGE_SIZE && (
            <Link
              href={`/admin/users?q=${encodeURIComponent(query)}&role=${role}&page=${page + 1}`}
              className="border border-line px-3 py-1.5 text-sm font-semibold"
            >
              Next →
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; role?: string }>;
}) {
  const sp = await searchParams;
  const query = (sp.q ?? "").trim();
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const role = ["all", "organizer", "player"].includes(sp.role ?? "") ? (sp.role as string) : "all";

  return (
    <div>
      <PageHeader
        eyebrow="Platform"
        title="Users"
        description="Search every account by name, email or user ID. Select Manage to view details, subscriptions and moderation options."
      />
      <div className="mt-6 flex flex-wrap gap-2">
        {([
          { id: "all", label: "All users" },
          { id: "organizer", label: "Organizers" },
          { id: "player", label: "Players" },
        ] as const).map((tab) => (
          <Link
            key={tab.id}
            href={`/admin/users?q=${encodeURIComponent(query)}&role=${tab.id}`}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
              role === tab.id ? "bg-ink text-canvas" : "border border-line"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>
      <form method="get" className="mt-4 flex flex-wrap gap-2">
        <input type="hidden" name="role" value={role} />
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Search name, email or user ID…"
          className={inputClass + " w-full max-w-md"}
        />
        <Button type="submit" variant="primary">
          Search
        </Button>
        {query && (
          <Link href="/admin/users" className="border border-line px-3 py-2 text-sm font-semibold">
            Clear
          </Link>
        )}
      </form>
      <div className="mt-6">
        <Suspense key={`${query}-${page}-${role}`} fallback={<Loading />}>
          <UsersList query={query} page={page} role={role} />
        </Suspense>
      </div>
    </div>
  );
}
