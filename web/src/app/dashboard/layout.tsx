import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/Logo";
import { MobileTabs, SidebarNav } from "@/components/dashboard/DashboardNav";
import { getEntitlements } from "@/lib/entitlements";

// Auth-dependent tree: Supabase Auth session loading must happen per
// request, never during prerendering (Next 16 Cache Components: Date.now()
// inside the auth session loader is an unstable value at prerender time).
export const instant = false;

async function Shell({ children }: { children: ReactNode }) {
  // Switch this subtree to request-time rendering BEFORE any Supabase client
  // exists: @supabase/ssr's GoTrue client schedules a session read that calls
  // Date.now(), which Next 16 Cache Components rejects during prerendering
  // ("unstable value"). io() must run inside the parent <Suspense> boundary.
  await io();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .maybeSingle();
  const name: string = profile?.display_name ?? "Organizer";
  const ent = await getEntitlements(supabase);
  const { data: isAdmin } = await supabase.rpc("is_platform_admin");

  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col bg-night p-5 text-white lg:sticky lg:top-0 lg:flex lg:h-screen">
        <Link href="/dashboard" aria-label="Khelayon dashboard">
          <Logo tone="light" />
        </Link>
        <div className="mt-8">
          <SidebarNav />
        </div>
        <Link
          href="/dashboard/tournaments/new"
          className="mt-7 flex items-center justify-center gap-2 bg-accent px-3 py-2.5 text-sm font-bold text-ink transition hover:brightness-95"
        >
          <Plus size={16} aria-hidden />
          New tournament
        </Link>
        <div className="mt-auto border-t border-night-line pt-4">
          {isAdmin === true && (
            <Link
              href="/admin"
              className="mb-3 block border border-white/25 px-3 py-2 text-center text-sm font-semibold text-white hover:bg-white/10"
            >
              Platform admin
            </Link>
          )}
          <p className="truncate px-1 text-sm font-medium">{name}</p>
          {ent && (
            <div className="mt-2 px-1">
              {ent.is_premium ? (
                <p className="border border-accent px-2 py-1 text-xs font-bold uppercase text-accent">
                  Premium
                  {ent.expires_at
                    ? ` · until ${new Date(ent.expires_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
                    : ""}
                </p>
              ) : (
                <Link href="/pricing" className="block text-xs font-semibold text-white/70 underline">
                  Free plan · see Premium
                </Link>
              )}
            </div>
          )}
          <form action="/auth/signout" method="post" className="mt-3">
            <button className="w-full rounded-sm border border-white/25 px-3 py-2 text-sm font-semibold text-white hover:bg-white/10">
              Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0 flex-1 pb-24 lg:pb-0">
        <div className="flex items-center justify-between border-b border-line bg-canvas px-5 py-3 lg:hidden">
          <Link href="/dashboard" aria-label="Khelayon dashboard">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            {isAdmin === true && (
              <Link
                href="/admin"
                className="rounded-sm border border-line bg-surface px-3 py-1.5 text-sm font-semibold"
              >
                Admin
              </Link>
            )}
            <form action="/auth/signout" method="post">
              <button className="rounded-sm border border-line bg-surface px-3 py-1.5 text-sm font-semibold">
                Sign out
              </button>
            </form>
          </div>
        </div>
        <div className="mx-auto max-w-5xl px-5 py-8 lg:py-12">{children}</div>
      </div>

      <MobileTabs />
    </div>
  );
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
