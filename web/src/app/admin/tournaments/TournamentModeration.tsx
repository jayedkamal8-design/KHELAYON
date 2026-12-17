"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/Button";
import { inputClass } from "@/components/dashboard/FormField";
import { idleState, type ActionState } from "@/lib/formState";
import { setTournamentState } from "../actions";

// Archive / suspend / restore any tournament, with a reason kept in the log.
export function TournamentModeration({
  tournamentId,
  status,
}: {
  tournamentId: string;
  status: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(setTournamentState, idleState);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm font-semibold underline">
        Moderate…
      </button>
    );
  }

  return (
    <form action={action} className="w-64 border border-line bg-canvas p-3 text-left">
      <input type="hidden" name="tournamentId" value={tournamentId} />
      <label className="block text-xs font-semibold text-muted">
        Reason (kept in the log)
        <input name="reason" maxLength={200} className={inputClass + " mt-1 block w-full"} />
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        {status !== "archived" && (
          <Button type="submit" name="state" value="archived" variant="secondary" disabled={pending}>
            Archive
          </Button>
        )}
        {status !== "suspended" && (
          <Button type="submit" name="state" value="suspended" variant="secondary" disabled={pending}>
            Suspend
          </Button>
        )}
        {(status === "archived" || status === "suspended") && (
          <Button type="submit" name="state" value="restored" variant="accent" disabled={pending}>
            Restore
          </Button>
        )}
        <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
          Close
        </Button>
      </div>
      {state.message && (
        <p role={state.ok ? "status" : "alert"} className={`mt-2 text-xs font-semibold ${state.ok ? "text-success" : "text-danger"}`}>
          {state.message}
        </p>
      )}
    </form>
  );
}
