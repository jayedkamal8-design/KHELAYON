import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Loading } from "@/components/Loading";
import { Button } from "@/components/Button";
import { inputClass } from "@/components/dashboard/FormField";

type Row = {
  id: string;
  actor_id: string | null;
  actor_email: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
};

const PAGE_SIZE = 30;

async function ActivityList({ query, page }: { query: string; page: number }) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_activity", {
    p_query: query,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  if (error) {
    return (
      <p className="border border-line bg-surface p-5 text-sm text-danger">
        The activity log could not be loaded: {error.message}.
      </p>
    );
  }
  const rows = (data ?? []) as Row[];
  if (rows.length === 0) {
    return (
      <p className="border border-line bg-surface p-5 text-sm text-ink-2">
        Nothing in the log{query ? ` matching "${query}"` : ""} yet.
      </p>
    );
  }

  return (
    <div>
      <ul className="divide-y divide-line border border-line bg-surface">
        {rows.map((r) => (
          <li key={r.id} className="px-4 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-mono text-sm font-semibold">{r.action}</p>
              <p className="text-xs text-muted">{r.created_at.slice(0, 16).replace("T", " ")}</p>
            </div>
            <p className="mt-0.5 text-sm text-ink-2">
              by <span className="font-mono text-xs">{r.actor_email ?? r.actor_id ?? "system"}</span>
              {r.entity_type && (
                <>
                  {" "}
                  on {r.entity_type}{" "}
                  <span className="font-mono text-xs">{r.entity_id ?? ""}</span>
                </>
              )}
            </p>
            {r.details && Object.keys(r.details).length > 0 && (
              <details className="mt-1">
                <summary className="cursor-pointer text-xs font-semibold text-muted">details</summary>
                <pre className="mt-1 overflow-x-auto border border-line bg-canvas p-2 text-xs">
                  {JSON.stringify(r.details, null, 2)}
                </pre>
              </details>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-4 flex items-center justify-between">
        <p className="text-sm text-ink-2">
          Page {page}
          {rows.length === PAGE_SIZE ? "" : " (last page)"}
        </p>
        <div className="flex gap-2">
          {page > 1 && (
            <Link
              href={`/admin/activity?q=${encodeURIComponent(query)}&page=${page - 1}`}
              className="border border-line px-3 py-1.5 text-sm font-semibold"
            >
              ← Previous
            </Link>
          )}
          {rows.length === PAGE_SIZE && (
            <Link
              href={`/admin/activity?q=${encodeURIComponent(query)}&page=${page + 1}`}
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

export default async function AdminActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const query = (sp.q ?? "").trim();
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  return (
    <div>
      <PageHeader
        eyebrow="Commerce"
        title="Activity log"
        description="Every administrative action: who, what, when, why, and the before/after state."
      />
      <form method="get" className="mt-6 flex flex-wrap gap-2">
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Filter by action or actor email…"
          className={inputClass + " w-full max-w-md"}
        />
        <Button type="submit" variant="primary">
          Filter
        </Button>
      </form>
      <div className="mt-6">
        <Suspense key={`${query}-${page}`} fallback={<Loading />}>
          <ActivityList query={query} page={page} />
        </Suspense>
      </div>
    </div>
  );
}
