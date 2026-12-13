"use client";

import { useActionState } from "react";
import { Button } from "@/components/Button";
import { idleState, type ActionState } from "@/lib/formState";
import { confirmResult, rejectResult, reopenResult } from "./actions";

function Msg({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={`mt-3 text-sm font-semibold ${state.ok ? "text-success" : "text-danger"}`}
    >
      {state.message}
    </p>
  );
}

export function AwaitingControls({
  tournamentId,
  matchId,
}: {
  tournamentId: string;
  matchId: string;
}) {
  const [cState, cAction, cPending] = useActionState<ActionState, FormData>(confirmResult, idleState);
  const [rState, rAction, rPending] = useActionState<ActionState, FormData>(rejectResult, idleState);
  return (
    <section aria-labelledby="review" className="border border-line bg-surface p-5">
      <h2 id="review" className="font-semibold">
        Review this result
      </h2>
      <p className="mt-1 max-w-xl text-sm text-ink-2">
        Confirming makes the result official. It updates standings and moves a
        knockout winner into the next round. Rejecting removes the entered result
        so it can be entered again. Only the tournament owner or manager can do either.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <form action={cAction}>
          <input type="hidden" name="tournamentId" value={tournamentId} />
          <input type="hidden" name="matchId" value={matchId} />
          <Button type="submit" variant="accent" disabled={cPending || rPending}>
            {cPending ? "Confirming..." : "Confirm result"}
          </Button>
        </form>
        <form action={rAction}>
          <input type="hidden" name="tournamentId" value={tournamentId} />
          <input type="hidden" name="matchId" value={matchId} />
          <Button type="submit" variant="secondary" disabled={cPending || rPending}>
            {rPending ? "Rejecting..." : "Reject result"}
          </Button>
        </form>
      </div>
      <Msg state={cState} />
      <Msg state={rState} />
    </section>
  );
}

export function ReopenControls({
  tournamentId,
  matchId,
}: {
  tournamentId: string;
  matchId: string;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(reopenResult, idleState);
  return (
    <section aria-labelledby="reopen" className="border border-line bg-surface p-5">
      <h2 id="reopen" className="font-semibold">
        Correct this result
      </h2>
      <p className="mt-1 max-w-xl text-sm text-ink-2">
        Reopening takes the result back to review so it can be corrected, and
        removes the winner from the next round. It is not possible once the next
        round has started.
      </p>
      <form action={action} className="mt-4">
        <input type="hidden" name="tournamentId" value={tournamentId} />
        <input type="hidden" name="matchId" value={matchId} />
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Reopening..." : "Reopen result"}
        </Button>
      </form>
      <Msg state={state} />
    </section>
  );
}
