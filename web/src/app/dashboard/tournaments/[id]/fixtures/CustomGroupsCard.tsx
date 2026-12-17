"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/Button";
import { selectClass } from "@/components/dashboard/FormField";
import { idleState, type ActionState } from "@/lib/formState";
import { saveCustomGroups } from "./actions";

const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

// Organizer picks which entry goes into which group instead of the draw.
export function CustomGroupsCard({
  tournamentId,
  entries,
  current,
}: {
  tournamentId: string;
  entries: { id: string; name: string }[];
  current: Record<string, string> | null;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    saveCustomGroups,
    idleState
  );
  const [assignment, setAssignment] = useState<Record<string, string>>(() => {
    const base: Record<string, string> = {};
    for (const e of entries) base[e.id] = current?.[e.id] ?? "";
    return base;
  });

  const allSet = entries.every((e) => /^[A-H]$/.test(assignment[e.id] ?? ""));

  return (
    <form action={action} className="border border-line bg-surface p-5">
      <input type="hidden" name="tournamentId" value={tournamentId} readOnly />
      <input
        type="hidden"
        name="assignment"
        value={JSON.stringify(assignment)}
        readOnly
      />
      <h2 className="font-semibold">Custom groups</h2>
      <p className="mt-1 max-w-xl text-sm text-ink-2">
        Put every team into a group yourself. The preview and the saved
        fixtures use this instead of the automatic draw. Each group needs at
        least 2 teams.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {entries.map((e) => (
          <label
            key={e.id}
            className="flex items-center justify-between gap-3 border border-line bg-canvas px-3 py-2 text-sm"
          >
            <span className="truncate font-medium">{e.name}</span>
            <select
              aria-label={`Group for ${e.name}`}
              value={assignment[e.id] ?? ""}
              onChange={(ev) =>
                setAssignment((prev) => ({ ...prev, [e.id]: ev.target.value }))
              }
              className={`${selectClass} w-20 shrink-0`}
            >
              <option value="">—</option>
              {LETTERS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="submit" name="intent" value="save" variant="accent" disabled={pending || !allSet}>
          {pending ? "Saving..." : "Save groups"}
        </Button>
        <Button type="submit" name="intent" value="clear" variant="secondary" disabled={pending}>
          Use automatic draw
        </Button>
        {!allSet && (
          <p className="text-xs text-muted">Assign a group to every team first.</p>
        )}
      </div>
      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`mt-3 text-sm font-semibold ${state.ok ? "text-success" : "text-danger"}`}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
