import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN } from "@/lib/formState";
import { participantLabel } from "@/lib/tournamentMeta";
import { NewEntryForm } from "./NewEntryForm";
import { Loading } from "@/components/Loading";

async function Loader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const supabase = await createClient();
  const t = await getOwnTournament(supabase, id);
  if (!t) notFound();

  return (
    <div className="space-y-8">
      <header>
        <Link
          href={`/dashboard/tournaments/${t.id}/entries`}
          className="text-sm font-semibold underline"
        >
          Back to entries
        </Link>
        <p className="mt-3 text-xs font-semibold uppercase tracking-widest text-muted">
          {t.name} · {participantLabel(t.participant_type)}
        </p>
        <h1 className="mt-1 font-display text-5xl font-black uppercase tracking-tight">
          Add entry
        </h1>
      </header>
      <NewEntryForm tournamentId={t.id} participantType={t.participant_type} />
    </div>
  );
}

export default function NewEntryPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <Loader params={params} />
    </Suspense>
  );
}
