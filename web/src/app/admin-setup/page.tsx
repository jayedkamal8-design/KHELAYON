import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Loading } from "@/components/Loading";
import { BootstrapForm } from "./BootstrapForm";
import { Suspense } from "react";

// Auth-dependent tree: Supabase Auth session loading must happen per
// request, never during prerendering (Next 16 Cache Components: Date.now()
// inside the auth session loader is an unstable value at prerender time).
export const instant = false;

// One-time Super Admin setup. Deliberately OUTSIDE /admin (that area is gated
// on an existing admin): this page only requires a signed-in account, shows
// exactly which account will be promoted, and demands an explicit GRANT plus
// the deployment secret (ADMIN_BOOTSTRAP_SECRET) that never leaves the server.
async function SetupBody() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/admin-setup");

  const [{ data: state }, { data: profile }] = await Promise.all([
    supabase.rpc("admin_bootstrap_state"),
    supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
  ]);
  const s = (Array.isArray(state) ? state[0] : state) as
    | { bootstrap_open: boolean; admin_count: number }
    | null;

  return (
    <div className="space-y-8">

      <div className="border border-line bg-surface p-6">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
          The account that will become Super Admin
        </h2>
        <p className="mt-2 font-display text-2xl font-black">
          {profile?.display_name || "Unnamed account"}
        </p>
        <p className="text-sm text-muted">{user.email}</p>
        <p className="mt-2 text-xs text-muted">User id: {user.id}</p>
      </div>

      {s && !s.bootstrap_open ? (
        <div className="border border-line bg-surface p-6">
          <p className="font-semibold">Bootstrap is permanently closed.</p>
          <p className="mt-2 text-sm text-muted">
            {s.admin_count} Super Admin{s.admin_count === 1 ? "" : "s"} already exist. The first admin
            disables this route forever — additional admins are granted only from the Supabase SQL
            editor (see Admin launch notes in docs/ADMIN_LAUNCH.md).
          </p>
          <Link
            href="/admin"
            className="mt-4 inline-block rounded-full bg-ink px-5 py-2 text-sm font-semibold text-canvas"
          >
            Go to admin
          </Link>
        </div>
      ) : (
        <BootstrapForm email={user.email ?? ""} />
      )}
    </div>
  );
}

export default function AdminSetupPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-8 px-4 py-12">
      <PageHeader
        title="Super Admin setup"
        description="One-time promotion of the account you are signed in with."
      />
      <Suspense fallback={<Loading />}>
        <SetupBody />
      </Suspense>
    </div>
  );
}
