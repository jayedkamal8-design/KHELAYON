import { Suspense } from "react";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Loading } from "@/components/Loading";
import { supabaseLoadError } from "@/lib/logSupabaseError";

type ReportRow = {
  report_id: string;
  kind: string;
  reported_user_id: string | null;
  reported_label: string | null;
  match_id: string | null;
  match_label: string | null;
  category: string | null;
  reason: string;
  status: string;
  reporter_id: string;
  created_at: string;
};

async function resolveReport(formData: FormData) {
  "use server";
  await requireAdmin();
  const id = String(formData.get("reportId") ?? "");
  const kind = String(formData.get("kind") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!id || !["user", "match"].includes(kind) || !["resolved", "dismissed"].includes(status)) return;
  const supabase = await createClient();
  await supabase.rpc("admin_resolve_report", {
    p_report_id: id,
    p_kind: kind,
    p_status: status,
  });
  revalidatePath("/admin/reports");
}

async function ReportList() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_reports", { p_limit: 50, p_offset: 0 });
  if (error) throw supabaseLoadError("admin.reports.notloadreports", error, "Could not load reports");
  const rows = (data ?? []) as ReportRow[];

  return (
    <div className="space-y-4">
      {rows.length === 0 && (
        <p className="border border-line bg-surface p-6 text-center text-muted">
          No reports filed. When users report a profile or a match result, they show up here.
        </p>
      )}
      {rows.map((r) => (
        <div key={`${r.kind}-${r.report_id}`} className="border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-muted">
                {r.kind === "user" ? "Profile report" : "Match report"}
                {r.category ? ` · ${r.category.replace("_", " ")}` : ""} · {r.status}
              </p>
              <p className="mt-1 font-semibold">
                {r.kind === "user"
                  ? `User: ${r.reported_label || r.reported_user_id || "unknown"}`
                  : `Match: ${r.match_label || r.match_id}`}
              </p>
              <p className="mt-1 text-sm text-muted">{r.reason}</p>
              <p className="mt-1 text-xs text-muted">
                Filed {new Date(r.created_at).toLocaleString()} · reporter {r.reporter_id.slice(0, 8)}…
              </p>
            </div>
            {r.status === "open" && (
              <form action={resolveReport} className="flex gap-2">
                <input type="hidden" name="reportId" value={r.report_id} />
                <input type="hidden" name="kind" value={r.kind} />
                <button
                  type="submit"
                  name="status"
                  value="resolved"
                  className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-canvas"
                >
                  Resolve
                </button>
                <button
                  type="submit"
                  name="status"
                  value="dismissed"
                  className="rounded-full border border-line px-4 py-2 text-sm font-semibold"
                >
                  Dismiss
                </button>
              </form>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export default async function AdminReportsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & moderation"
        description="User-filed reports about profiles and match results. Resolving is logged in the audit trail."
      />
      <Suspense fallback={<Loading />}>
        <ReportList />
      </Suspense>
    </div>
  );
}
