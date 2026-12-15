"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/Button";
import { inputClass } from "@/components/dashboard/FormField";
import { idleState, type ActionState } from "@/lib/formState";
import { createFixtures, resetFixtures } from "./actions";

export function CreateFixturesForm({
  tournamentId,
  seed,
  mode,
  double,
  entryKey,
  matchCount,
}: {
  tournamentId: string;
  seed: number;
  mode: string;
  double: boolean;
  entryKey: string;
  matchCount: number;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    createFixtures,
    idleState
  );
  return (
    <form action={formAction} className="border border-line bg-surface p-5">
      <input type="hidden" name="tournamentId" value={tournamentId} />
      <input type="hidden" name="seed" value={seed} />
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="double" value={double ? "1" : "0"} />
      <input type="hidden" name="entryKey" value={entryKey} />
      <h2 className="font-semibold">Save these fixtures</h2>
      <p className="mt-1 max-w-xl text-sm text-ink-2">
        This saves exactly the {matchCount} matches shown above. Fixtures are never
        replaced automatically. Afterwards they can only be reset by the
        tournament owner or manager, and only before any match has started.
      </p>
      <div className="mt-4 grid max-w-xl gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Kick-off of the first match (optional)
          <input
            name="startWhen"
            type="datetime-local"
            className={`${inputClass} mt-1.5`}
          />
        </label>
        <label className="text-sm font-semibold">
          Minutes between matches
          <input
            name="gapMinutes"
            type="number"
            min={1}
            max={1440}
            defaultValue={60}
            className={`${inputClass} mt-1.5`}
          />
        </label>
        <p className="text-xs text-muted sm:col-span-2">
          Leave the first field empty to create the fixtures without times — you
          can set kick-offs on each match later. Times are shown in Bangladesh
          time (Asia/Dhaka).
        </p>
      </div>
      <div className="mt-4">
        <Button type="submit" variant="accent" disabled={pending}>
          {pending ? "Saving..." : `Create ${matchCount} matches`}
        </Button>
      </div>
      {state.message && (
        <p role="alert" className="mt-3 text-sm font-semibold text-danger">
          {state.message}
        </p>
      )}
    </form>
  );
}

export function ResetFixtures({ tournamentId }: { tournamentId: string }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    resetFixtures,
    idleState
  );
  const [confirming, setConfirming] = useState(false);
  return (
    <section aria-labelledby="reset" className="border border-line bg-surface p-5">
      <h2 id="reset" className="font-semibold">
        Reset fixtures
      </h2>
      <p className="mt-1 max-w-xl text-sm text-ink-2">
        Removes all matches so you can generate them again. Only possible before
        any match has started.
      </p>
      {!confirming ? (
        <div className="mt-4">
          <Button type="button" variant="secondary" onClick={() => setConfirming(true)}>
            Reset fixtures...
          </Button>
        </div>
      ) : (
        <form action={formAction} className="mt-4">
          <input type="hidden" name="tournamentId" value={tournamentId} />
          <p className="text-sm font-semibold">
            This removes every match from the schedule. Are you sure?
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button key="yes" type="submit" variant="primary" disabled={pending}>
              {pending ? "Removing..." : "Yes, remove all matches"}
            </Button>
            <Button
              key="no"
              type="button"
              variant="secondary"
              onClick={() => setConfirming(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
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
