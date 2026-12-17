"use client";

import { useActionState } from "react";
import { Button } from "@/components/Button";
import { Field, selectClass } from "@/components/dashboard/FormField";
import { idleState, type ActionState } from "@/lib/formState";
import { chooseManOfMatch } from "./live/actions";

export type MotmPlayer = { id: string; name: string; shirt: number | null; team: string };

export function ManOfMatchForm({
  tournamentId,
  matchId,
  players,
  current,
}: {
  tournamentId: string;
  matchId: string;
  players: MotmPlayer[];
  current: string | null;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    chooseManOfMatch,
    idleState
  );
  return (
    <section aria-labelledby="motm" className="border border-line bg-surface p-5">
      <h2 id="motm" className="font-semibold">
        Man of the match
      </h2>
      <form action={action} className="mt-3">
        <input type="hidden" name="tournamentId" value={tournamentId} />
        <input type="hidden" name="matchId" value={matchId} />
        <Field label="Player" htmlFor="motmPlayer">
          <div className="flex flex-wrap gap-2">
            <select
              id="motmPlayer"
              name="playerId"
              defaultValue={current ?? ""}
              className={`${selectClass} sm:max-w-sm`}
            >
              <option value="">Not chosen</option>
              {players.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.team}: {p.shirt !== null ? `#${p.shirt} ` : ""}
                  {p.name}
                </option>
              ))}
            </select>
            <Button type="submit" variant="secondary" disabled={pending}>
              {pending ? "Saving..." : "Save"}
            </Button>
          </div>
        </Field>
        {state.message && (
          <p
            role={state.ok ? "status" : "alert"}
            className={`mt-2 text-sm font-semibold ${state.ok ? "text-success" : "text-danger"}`}
          >
            {state.message}
          </p>
        )}
      </form>
    </section>
  );
}
