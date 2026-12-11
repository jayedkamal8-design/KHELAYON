import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/Logo";
import { MobileTabs, SidebarNav } from "@/components/dashboard/DashboardNav";

const comingLater = [
  "Registrations",
  "Fixtures",
  "Match centre",
  "Standings",
  "Media studio",
];

async function Shell({ children }: { children: ReactNode }) {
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

  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col bg-night p-5 text-white lg:sticky lg:top-0 lg:flex lg:h-screen">
        <Link href="/dashboard" aria-label="Khelayon dashboard">
          <Logo tone="light" />
        </Link>
        <div className="mt-8">
          <SidebarNav />
        </div>
        <div className="mt-8">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-widest text-white/50">
            Coming later
          </p>
          <ul className="mt-2 space-y-1">
            {comingLater.map((c) => (
              <li key={c} className="px-3 py-1.5 text-sm text-white/40">
                {c}
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-auto border-t border-night-line pt-4">
          <p className="truncate px-1 text-sm font-medium">{name}</p>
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
          <form action="/auth/signout" method="post">
            <button className="rounded-sm border border-line bg-surface px-3 py-1.5 text-sm font-semibold">
              Sign out
            </button>
          </form>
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
