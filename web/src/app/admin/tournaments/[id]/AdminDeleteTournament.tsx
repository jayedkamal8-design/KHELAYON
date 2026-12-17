"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/Button";
import { inputClass } from "@/components/dashboard/FormField";
import { idleState, type ActionState } from "@/lib/formState";
import { deleteTournamentAdmin } from "../../actions";

// Admin-side permanent deletion: the same safeguards as the organizer flow
// (type the name; the database refuses when payment records exist).
export function AdminDeleteTournament({
  tournamentId,
  tournamentName,
}: {
  tournamentId: string;
  tournamentName: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [state, action, pending] = useActionState<ActionState, FormData>(
    deleteTournamentAdmin,
    idleState
  );

  return (
    <section className="border border-danger/40 bg-surface p-5">
      <h2 className="font-display text-xl font-black uppercase text-danger">Delete tournament</h2>
      <p className="mt-1 max-w-2xl text-sm text-ink-2">
        Permanent removal of this tournament and its fixtures, entries and results.
        Refused when payment records exist (archive instead). The deletion is logged
        with your admin ID and the reason.
      </p>

      {!confirming ? (
        <Button type="button" variant="secondary" className="mt-3" onClick={() => setConfirming(true)}>
          Delete permanently…
        </Button>
      ) : (
        <form action={action} className="mt-3 space-y-3">
          <input type="hidden" name="tournamentId" value={tournamentId} />
          <label className="block text-xs font-semibold text-muted">
            Reason (kept in the audit log)
            <input name="reason" maxLength={200} className={inputClass + " mt-1 block w-full max-w-md"} />
          </label>
          <label className="block text-xs font-semibold text-muted">
            Type <span className="font-mono text-ink">{tournamentName}</span> to confirm
            <input
              name="nameConfirm"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              className={inputClass + " mt-1 block w-full max-w-md"}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" disabled={pending || typed.trim() === ""}>
              {pending ? "Deleting…" : "Delete permanently"}
            </Button>
            <Button type="button" variant="secondary" onClick={() => { setConfirming(false); setTyped(""); }}>
              Keep it
            </Button>
          </div>
          {state.message && (
            <p role={state.ok ? "status" : "alert"} className={`text-sm font-semibold ${state.ok ? "text-success" : "text-danger"}`}>
              {state.message}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
