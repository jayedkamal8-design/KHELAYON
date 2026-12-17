import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Loading } from "@/components/Loading";

async function SettingsBody() {
  await requireAdmin();
  const supabase = await createClient();
  const { data: state } = await supabase.rpc("admin_bootstrap_state");
  const s = (Array.isArray(state) ? state[0] : state) as
    | { bootstrap_open: boolean; admin_count: number }
    | null;

  return (
    <div className="space-y-6">

      <div className="border border-line bg-surface p-6">
        <h2 className="font-display text-lg font-black uppercase tracking-wide">Super Admin bootstrap</h2>
        <dl className="mt-3 space-y-1 text-sm">
          <div className="flex justify-between border-b border-line py-1">
            <dt className="text-muted">Bootstrap route</dt>
            <dd className="font-semibold">{s?.bootstrap_open ? "Open (/admin-setup)" : "Permanently disabled"}</dd>
          </div>
          <div className="flex justify-between border-b border-line py-1">
            <dt className="text-muted">Platform admins</dt>
            <dd className="font-semibold">{s?.admin_count ?? "—"}</dd>
          </div>
        </dl>
        <p className="mt-3 text-sm text-muted">
          The bootstrap route closes itself the moment the first Super Admin exists — even if the
          deployment secret is still set. To add more Super Admins later, run this in the Supabase SQL
          editor (never from the app):
        </p>
        <pre className="mt-2 overflow-x-auto rounded-xl bg-ink p-4 text-xs text-canvas">{`select public.grant_platform_admin('admin@example.com');`}</pre>
      </div>

      <div className="border border-line bg-surface p-6">
        <h2 className="font-display text-lg font-black uppercase tracking-wide">Where the other knobs live</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
          <li>
            Plans, prices and promo codes:{" "}
            <Link href="/admin/pricing" className="underline">
              Pricing &amp; plans
            </Link>
            .
          </li>
          <li>
            Per-plan storage limits: <code>plans.limits.storage_mb</code> (change in Supabase SQL editor);
            usage is on{" "}
            <Link href="/admin/storage" className="underline">
              Storage usage
            </Link>
            .
          </li>
          <li>
            Per-tournament live scorecard visibility is set by each organizer in the tournament admin
            (Live Settings) — it is intentionally not a global switch.
          </li>
        </ul>
      </div>
    </div>
  );
}

export default function AdminSettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform settings"
        description="Bootstrap state and the small set of platform-level knobs."
      />
      <Suspense fallback={<Loading />}>
        <SettingsBody />
      </Suspense>
    </div>
  );
}
