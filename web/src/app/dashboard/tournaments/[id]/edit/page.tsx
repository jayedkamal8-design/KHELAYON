import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getWorkspaces } from "@/lib/tournaments";
import { UUID_PATTERN } from "@/lib/formState";
import { TOURNAMENT_COLUMNS, type Tournament } from "@/lib/tournamentMeta";
import { EditTournamentForm } from "./EditTournamentForm";
import { DeleteTournamentPanel } from "./DeleteTournamentPanel";
import { Loading } from "@/components/Loading";
import { supabaseLoadError } from "@/lib/logSupabaseError";

async function EditLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const workspaces = await getWorkspaces(supabase);
  const { data, error } = await supabase
    .from("tournaments")
    .select(TOURNAMENT_COLUMNS)
    .eq("id", id)
    .in(
      "organization_id",
      workspaces.map((w) => w.id)
    )
    .maybeSingle();

  if (error) throw supabaseLoadError("dashboard.editTournament.loadtournament", error, "Could not load tournament");
  if (!data) notFound();
  const t = data as unknown as Tournament;
  const orgName = workspaces.find((w) => w.id === t.organization_id)?.name ?? null;

  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-display text-4xl font-black uppercase tracking-tight sm:text-5xl">
          Edit details
        </h1>
      </header>
      <EditTournamentForm t={t} userId={user?.id ?? ""} organizerName={orgName} />
      <DeleteTournamentPanel tournamentId={t.id} tournamentName={t.name} />
    </div>
  );
}

export default function EditTournamentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <EditLoader params={params} />
    </Suspense>
  );
}
