import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Loading } from "@/components/Loading";
import { Button } from "@/components/Button";
import { inputClass, selectClass } from "@/components/dashboard/FormField";
import { TournamentModeration } from "./TournamentModeration";

type Row = {
  id: string;
  name: string;
  slug: string;
  sport: string;
  format: string;
  status: string;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
  organizer_email: string | null;
  organization_name: string | null;
  entry_count: number;
  match_count: number;
};

const PAGE_SIZE = 20;
const STATUSES = ["draft", "published", "completed", "archived", "suspended"];

async function TournamentList({
  query,
  status,
  page,
}: {
  query: string;
  status: string;
  page: number;
}) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_tournaments", {
    p_query: query,
    p_status: status,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  if (error) {
    return (
      <p className="border border-line bg-surface p-5 text-sm text-danger">
        Tournaments could not be loaded: {error.message}.
      </p>
    );
  }
  const rows = (data ?? []) as Row[];
  if (rows.length === 0) {
    return (
      <p className="border border-line bg-surface p-5 text-sm text-ink-2">
        No tournaments match these filters.
      </p>
    );
  }

  return (
    <div>
      <div className="overflow-x-auto border border-line bg-surface">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-xs uppercase tracking-widest text-muted">
              <th className="px-4 py-3 font-semibold">Tournament</th>
              <th className="px-4 py-3 font-semibold">Organizer</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Dates</th>
              <th className="px-4 py-3 font-semibold">Entries</th>
              <th className="px-4 py-3 font-semibold">Matches</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} className="border-b border-line align-top last:border-0">
                <td className="px-4 py-3">
                  <p className="font-semibold">{t.name}</p>
                  <p className="text-xs text-ink-2">
                    {t.sport} · {t.format.replace(/_/g, " ")}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <p className="text-ink-2">{t.organizer_email ?? "—"}</p>
                  <p className="text-xs text-muted">{t.organization_name ?? ""}</p>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`border px-1.5 py-0.5 text-xs font-semibold ${
                      t.status === "published"
                        ? "border-success text-success"
                        : t.status === "suspended"
                          ? "border-danger text-danger"
                          : "border-line text-ink-2"
                    }`}
                  >
                    {t.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-ink-2">
                  {t.start_date ? t.start_date : "—"}
                  {t.end_date && t.end_date !== t.start_date ? ` → ${t.end_date}` : ""}
                </td>
                <td className="px-4 py-3">{t.entry_count}</td>
                <td className="px-4 py-3">{t.match_count}</td>
                <td className="px-4 py-3">
                  <p>
                    <Link
                      href={`/admin/tournaments/${t.id}`}
                      className="text-sm font-semibold underline"
                    >
                      Details
                    </Link>
                  </p>
                  <p>
                    <Link
                      href={`/t/${t.slug}`}
                      className="text-sm font-semibold underline"
                    >
                      Public page
                    </Link>
                  </p>
                  <div className="mt-2">
                    <TournamentModeration tournamentId={t.id} status={t.status} />
                  </div>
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
              href={`/admin/tournaments?q=${encodeURIComponent(query)}&status=${status}&page=${page - 1}`}
              className="border border-line px-3 py-1.5 text-sm font-semibold"
            >
              ← Previous
            </Link>
          )}
          {rows.length === PAGE_SIZE && (
            <Link
              href={`/admin/tournaments?q=${encodeURIComponent(query)}&status=${status}&page=${page + 1}`}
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

export default async function AdminTournamentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const query = (sp.q ?? "").trim();
  const status = (sp.status ?? "").trim();
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  return (
    <div>
      <PageHeader
        eyebrow="Platform"
        title="Tournaments"
        description="Every tournament on the platform. Open a public page to review it; moderate with a logged reason when justified."
      />
      <form method="get" className="mt-6 flex flex-wrap items-end gap-2">
        <label className="text-xs font-semibold text-muted">
          Search
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Name, sport or organizer email…"
            className={inputClass + " mt-1 block w-full max-w-sm"}
          />
        </label>
        <label className="text-xs font-semibold text-muted">
          Status
          <select name="status" defaultValue={status} className={selectClass + " mt-1 block"}>
            <option value="">All</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="primary">
          Filter
        </Button>
      </form>
      <div className="mt-6">
        <Suspense key={`${query}-${status}-${page}`} fallback={<Loading />}>
          <TournamentList query={query} status={status} page={page} />
        </Suspense>
      </div>
    </div>
  );
}
