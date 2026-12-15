import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN } from "@/lib/formState";
import { ENTRY_SELECT, type EntryRow } from "@/lib/entryMeta";
import { entryBulkKey } from "@/lib/bulkEntry";
import { participantLabel } from "@/lib/tournamentMeta";
import { BulkPasteForm } from "./BulkPasteForm";
import { Loading } from "@/components/Loading";

async function Loader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const supabase = await createClient();
  const t = await getOwnTournament(supabase, id);
  if (!t) notFound();

  const { data: existing } = await supabase
    .from("entries")
    .select(ENTRY_SELECT)
    .eq("tournament_id", id);
  const existingKeys = (existing ?? [])
    .map((e) => entryBulkKey(e as unknown as EntryRow))
    .filter((k): k is string => k !== null);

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
          Paste entries
        </h1>
      </header>
      <BulkPasteForm
        tournamentId={t.id}
        participantType={t.participant_type}
        existingKeys={existingKeys}
      />
    </div>
  );
}

export default function PasteEntriesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <Loader params={params} />
    </Suspense>
  );
}
