import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getWorkspaces } from "@/lib/tournaments";
import { UUID_PATTERN } from "@/lib/formState";
import { TOURNAMENT_COLUMNS, type Tournament } from "@/lib/tournamentMeta";
import { EditTournamentForm } from "./EditTournamentForm";
import { Loading } from "@/components/Loading";

async function EditLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const supabase = await createClient();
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

  if (error) throw new Error("Could not load tournament");
  if (!data) notFound();
  const t = data as unknown as Tournament;

  return (
    <div className="space-y-8">
      <header>
        <Link
          href={`/dashboard/tournaments/${t.id}`}
          className="text-sm font-semibold underline"
        >
          Back to tournament
        </Link>
        <h1 className="mt-3 font-display text-5xl font-black uppercase tracking-tight">
          Edit details
        </h1>
      </header>
      <EditTournamentForm t={t} />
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
