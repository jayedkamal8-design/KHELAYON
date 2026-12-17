"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/Button";
import { inputClass } from "@/components/dashboard/FormField";
import { idleState, type ActionState } from "@/lib/formState";
import { archiveTournament, deleteTournamentAction } from "../actions";

// Danger zone: archive or permanently delete a tournament. Deletion needs
// the tournament name typed out; the database additionally refuses when
// payments were recorded (archive instead).
export function DeleteTournamentPanel({
  tournamentId,
  tournamentName,
}: {
  tournamentId: string;
  tournamentName: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [deleteState, deleteAction, deletePending] = useActionState<ActionState, FormData>(
    deleteTournamentAction,
    idleState
  );
  const [archiveState, archiveAction, archivePending] = useActionState<ActionState, FormData>(
    archiveTournament,
    idleState
  );

  return (
    <section aria-labelledby="danger" className="border border-danger/40 bg-surface p-5">
      <h2 id="danger" className="font-display text-2xl font-extrabold uppercase text-danger">
        Danger zone
      </h2>

      <div className="mt-4 border-t border-line pt-4">
        <h3 className="font-semibold">Archive this tournament</h3>
        <p className="mt-1 max-w-2xl text-sm text-ink-2">
          Keeps every fixture, entry, payment and result on record but hides the
          tournament from public pages. Use this when deletion is blocked by
          financial records, or when you may need the history later.
        </p>
        <form action={archiveAction} className="mt-3">
          <input type="hidden" name="id" value={tournamentId} />
          <Button type="submit" variant="secondary" disabled={archivePending}>
            {archivePending ? "Archiving..." : "Archive tournament"}
          </Button>
        </form>
        {archiveState.message && (
          <p role={archiveState.ok ? "status" : "alert"} className={`mt-2 text-sm font-semibold ${archiveState.ok ? "text-success" : "text-danger"}`}>
            {archiveState.message}
          </p>
        )}
      </div>

      <div className="mt-6 border-t border-danger/30 pt-4">
        <h3 className="font-semibold text-danger">Delete this tournament permanently</h3>
        <p className="mt-1 max-w-2xl text-sm text-ink-2">
          Fixtures, entries, results, match events and the schedule will be removed
          for everyone. This cannot be undone. If payments have been recorded for
          this tournament, deletion is refused to protect financial records —
          archive it instead. A permanent audit note is kept.
        </p>

        {!confirming ? (
          <Button
            type="button"
            variant="secondary"
            className="mt-3"
            onClick={() => setConfirming(true)}
          >
            Delete tournament…
          </Button>
        ) : (
          <form action={deleteAction} className="mt-3 space-y-3">
            <input type="hidden" name="id" value={tournamentId} />
            <label className="block text-xs font-semibold text-muted">
              Reason (optional, kept in the audit record)
              <input name="reason" maxLength={200} className={inputClass + " mt-1"} />
            </label>
            <label className="block text-xs font-semibold text-muted">
              Type <span className="font-mono text-ink">{tournamentName}</span> to confirm
              <input
                name="nameConfirm"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                className={inputClass + " mt-1"}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                variant="primary"
                disabled={deletePending || typed.trim() === ""}
              >
                {deletePending ? "Deleting..." : "Delete permanently"}
              </Button>
              <Button type="button" variant="secondary" onClick={() => { setConfirming(false); setTyped(""); }}>
                Keep the tournament
              </Button>
            </div>
            {deleteState.message && (
              <p role={deleteState.ok ? "status" : "alert"} className={`text-sm font-semibold ${deleteState.ok ? "text-success" : "text-danger"}`}>
                {deleteState.message}
              </p>
            )}
          </form>
        )}
      </div>
    </section>
  );
}
