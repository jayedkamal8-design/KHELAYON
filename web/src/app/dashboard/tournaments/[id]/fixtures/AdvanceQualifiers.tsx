"use client";

import { useActionState } from "react";
import { Button } from "@/components/Button";
import { idleState, type ActionState } from "@/lib/formState";
import { advanceQualifiers } from "./actions";

// Fills the knockout once every group match has a confirmed result.
export function AdvanceQualifiers({ tournamentId }: { tournamentId: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    advanceQualifiers,
    idleState
  );
  return (
    <section aria-labelledby="advance" className="border border-line bg-surface p-5">
      <h2 id="advance" className="font-semibold">
        Knockout from the groups
      </h2>
      <p className="mt-1 max-w-xl text-sm text-ink-2">
        Once every group match has a confirmed result, fill the knockout with
        the top teams of each group (same ranking as the standings page).
        Running it again simply updates the slots.
      </p>
      <form action={action} className="mt-4">
        <input type="hidden" name="tournamentId" value={tournamentId} />
        <Button type="submit" variant="accent" disabled={pending}>
          {pending ? "Filling..." : "Fill the knockout from the group tables"}
        </Button>
      </form>
      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`mt-3 text-sm font-semibold ${state.ok ? "text-success" : "text-danger"}`}
        >
          {state.message}
        </p>
      )}
    </section>
  );
}
