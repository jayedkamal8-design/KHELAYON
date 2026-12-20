import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { UUID_PATTERN } from "@/lib/formState";
import { StatusChip, type Status } from "@/components/product/StatusChip";
import { TournamentTabs } from "@/components/dashboard/TournamentTabs";
import { supabaseLoadError } from "@/lib/logSupabaseError";

/**
 * Tournament workspace shell: breadcrumb, tournament name + status and the
 * contextual tab bar (Overview / Registrations / Fixtures / Standings /
 * Settings) shared by every page of this tournament — including deep pages
 * like a single entry or match, so back-navigation is always visible.
 */
export default async function TournamentWorkspaceLayout({
  params,
  children,
}: {
  params: Promise<{ id: string }>;
  children: ReactNode;
}) {
  return (
    <>
      <Suspense
        fallback={<div className="mb-6 h-28 animate-pulse bg-surface" aria-hidden />}
      >
        <TournamentContext params={params} />
      </Suspense>
      {children}
    </>
  );
}

async function TournamentContext({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tournaments")
    .select("id, name, status")
    .eq("id", id)
    .maybeSingle();
  if (error) throw supabaseLoadError("dashboard.tournamentLayout.loadtournament", error, "Could not load tournament");
  if (!data) notFound();
  const t = data as { id: string; name: string; status: string };

  return (
    <div className="mb-6">
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-muted"
      >
        <Link href="/dashboard/tournaments" className="hover:text-ink">
          My tournaments
        </Link>
        <span aria-hidden className="text-line">
          /
        </span>
        <span className="text-ink-2">{t.name}</span>
      </nav>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl font-black uppercase leading-none tracking-tight sm:text-4xl">
          {t.name}
        </h1>
        <StatusChip status={t.status as Status} />
      </div>
      <div className="mt-4 border-b border-line">
        <TournamentTabs id={t.id} />
      </div>
    </div>
  );
}
