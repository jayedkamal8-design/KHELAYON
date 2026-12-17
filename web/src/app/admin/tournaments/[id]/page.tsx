import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { UUID_PATTERN } from "@/lib/formState";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Loading } from "@/components/Loading";
import { TournamentModeration } from "../TournamentModeration";
import { AdminDeleteTournament } from "./AdminDeleteTournament";

type Detail = {
  tournament: {
    id: string;
    name: string;
    slug: string;
    sport: string;
    format: string;
    status: string;
    start_date: string | null;
    end_date: string | null;
    created_at: string;
  } | null;
  organizer_email: string | null;
  organization_name: string | null;
  entries: { id: string; kind: string; status: string; created_at: string }[];
  matches: {
    id: string;
    round: number | null;
    match_no: number | null;
    round_label: string | null;
    status: string;
    scheduled_at: string | null;
    home_score: number | null;
    away_score: number | null;
    outcome: string | null;
  }[];
};

async function TournamentAdminDetail({ id }: { id: string }) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_tournament_detail", {
    p_tournament: id,
  });
  if (error || !data) {
    return (
      <p className="border border-line bg-surface p-5 text-sm text-danger">
        The tournament could not be loaded: {error?.message ?? "unknown error"}.
      </p>
    );
  }
  const d = data as Detail;
  const t = d.tournament;
  if (!t) return <p className="border border-line bg-surface p-5 text-sm text-ink-2">Tournament not found.</p>;

  return (
    <div className="space-y-8">
      <section className="border border-line bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-semibold">{t.name}</p>
            <p className="text-sm text-ink-2">
              {t.sport} · {t.format.replace(/_/g, " ")} · {t.status}
            </p>
            <p className="mt-1 text-xs text-muted">
              Organizer: {d.organizer_email ?? "—"} · Workspace: {d.organization_name ?? "—"}
            </p>
            <p className="text-xs text-muted">
              {t.start_date ?? "no start"} {t.end_date ? `→ ${t.end_date}` : ""} · created{" "}
              {t.created_at.slice(0, 10)}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <Link href={`/t/${t.slug}`} className="text-sm font-semibold underline">
              Public page
            </Link>
            <TournamentModeration tournamentId={t.id} status={t.status} />
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
          Registrations ({d.entries.length})
        </h2>
        {d.entries.length === 0 ? (
          <p className="mt-2 border border-line bg-surface p-4 text-sm text-ink-2">No entries.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line border border-line bg-surface">
            {d.entries.map((e) => (
              <li key={e.id} className="flex items-center justify-between px-4 py-2 text-sm">
                <span className="font-mono text-xs">{e.id.slice(0, 8)}</span>
                <span>
                  {e.kind} · {e.status} · {e.created_at.slice(0, 10)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
          Fixtures & results ({d.matches.length})
        </h2>
        {d.matches.length === 0 ? (
          <p className="mt-2 border border-line bg-surface p-4 text-sm text-ink-2">No fixtures yet.</p>
        ) : (
          <div className="mt-2 overflow-x-auto border border-line bg-surface">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs uppercase tracking-widest text-muted">
                  <th className="px-4 py-2.5 font-semibold">Round</th>
                  <th className="px-4 py-2.5 font-semibold">Match</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Score</th>
                  <th className="px-4 py-2.5 font-semibold">Kick-off</th>
                </tr>
              </thead>
              <tbody>
                {d.matches.map((m) => (
                  <tr key={m.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-2.5">{m.round_label ?? m.round ?? "—"}</td>
                    <td className="px-4 py-2.5">#{m.match_no ?? "—"}</td>
                    <td className="px-4 py-2.5">{m.status}</td>
                    <td className="px-4 py-2.5">
                      {m.outcome ? `${m.home_score ?? 0} – ${m.away_score ?? 0}` : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-ink-2">
                      {m.scheduled_at ? m.scheduled_at.slice(0, 16).replace("T", " ") : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <AdminDeleteTournament tournamentId={t.id} tournamentName={t.name} />
    </div>
  );
}

export default async function AdminTournamentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  return (
    <div>
      <PageHeader
        breadcrumbs={[
          { label: "Tournaments", href: "/admin/tournaments" },
          { label: "Tournament" },
        ]}
        title="Tournament detail"
        description="Registrations, fixtures, results and moderation for this tournament."
      />
      <Suspense fallback={<Loading />}>
        <TournamentAdminDetail id={id} />
      </Suspense>
    </div>
  );
}
