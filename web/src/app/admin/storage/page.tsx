import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Loading } from "@/components/Loading";
import { supabaseLoadError } from "@/lib/logSupabaseError";

type StorageStat = {
  total_bytes: number;
  file_count: number;
  banner_bytes: number;
  banner_count: number;
  thumb_bytes: number;
  thumb_count: number;
  org_logo_bytes: number;
  org_logo_count: number;
  avatar_bytes: number;
  avatar_count: number;
  other_media_bytes: number;
  other_media_count: number;
};

function mb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

async function StorageStats() {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: stats, error }, { data: plans }] = await Promise.all([
    supabase.rpc("admin_storage_stats"),
    supabase.from("plans").select("code, name, limits").order("code"),
  ]);
  if (error) throw supabaseLoadError("admin.storage.stats", error, "Could not load storage stats");
  if (!stats) throw new Error("Storage stats are unavailable");
  const s = (Array.isArray(stats) ? stats[0] : stats) as StorageStat;

  const rows: { label: string; bytes: number; count: number }[] = [
    { label: "Banners", bytes: s.banner_bytes, count: s.banner_count },
    { label: "Card thumbnails", bytes: s.thumb_bytes, count: s.thumb_count },
    { label: "Organization logos", bytes: s.org_logo_bytes, count: s.org_logo_count },
    { label: "Avatars", bytes: s.avatar_bytes, count: s.avatar_count },
    { label: "Other tournament media", bytes: s.other_media_bytes, count: s.other_media_count },
  ];

  return (
    <div className="space-y-6">
      <div className="border border-line bg-surface p-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">Total in the media bucket</p>
        <p className="mt-1 font-display text-4xl font-black">{mb(s.total_bytes)}</p>
        <p className="text-sm text-muted">{s.file_count} files</p>
      </div>
      <div className="overflow-x-auto border border-line bg-surface">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase tracking-widest text-muted">
              <th className="px-3 py-2">Folder class</th>
              <th className="px-3 py-2 text-right">Files</th>
              <th className="px-3 py-2 text-right">Size</th>
              <th className="px-3 py-2 text-right">Share</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-b border-line last:border-0">
                <td className="px-3 py-2 font-semibold">{r.label}</td>
                <td className="px-3 py-2 text-right">{r.count}</td>
                <td className="px-3 py-2 text-right">{mb(r.bytes)}</td>
                <td className="px-3 py-2 text-right text-muted">
                  {s.total_bytes ? Math.round((r.bytes / s.total_bytes) * 100) : 0}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="border border-line bg-surface p-6">
        <h2 className="font-display text-lg font-black uppercase tracking-wide">Per-plan storage limits</h2>
        <p className="mt-2 text-sm text-muted">
          Uploads are refused server-side when a workspace&apos;s files exceed its plan limit
          (<code>assert_storage_quota</code> against <code>plans.limits.storage_mb</code>).
        </p>
        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase tracking-widest text-muted">
              <th className="px-3 py-2">Plan</th>
              <th className="px-3 py-2 text-right">Storage limit</th>
            </tr>
          </thead>
          <tbody>
            {(plans ?? []).map((p) => {
              const mb = (p.limits as { storage_mb?: number } | null)?.storage_mb;
              return (
                <tr key={p.code} className="border-b border-line last:border-0">
                  <td className="px-3 py-2 font-semibold">{p.name}</td>
                  <td className="px-3 py-2 text-right">
                    {typeof mb === "number" ? `${mb} MB` : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="border border-line bg-surface p-6">
        <h2 className="font-display text-lg font-black uppercase tracking-wide">
          What storage actually costs
        </h2>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-muted">
          <li>
            Binaries live in the Supabase <strong>Storage</strong> bucket <code>media</code>; PostgreSQL
            stores only paths and metadata. Every byte is billed: Supabase&apos;s Pro plan includes a
            storage allowance (50&nbsp;GB at the time of writing) and bills per additional GB-month —
            raising limits is <em>not</em> free capacity.
          </li>
          <li>
            Cards use generated 640×360 WebP thumbnails and banners are capped at 1600×900 WebP, so a
            replaced banner costs at most two files and cards never pull full-resolution images.
          </li>
          <li>
            Replaced and deleted files are cleaned up automatically (best-effort), and uploads to one
            tournament&apos;s folder are refused for everyone except that tournament&apos;s managers.
          </li>
          <li>
            If total usage approaches the project allowance, raise plan prices or lower
            <code>plans.limits.storage_mb</code> before adding capacity — that is a billing decision.
          </li>
        </ul>
      </div>
    </div>
  );
}

export default async function AdminStoragePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Storage usage"
        description="What the media bucket holds and how plan limits apply."
      />
      <Suspense fallback={<Loading />}>
        <StorageStats />
      </Suspense>
    </div>
  );
}
