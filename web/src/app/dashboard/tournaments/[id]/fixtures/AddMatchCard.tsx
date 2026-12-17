"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/Button";
import { Field, inputClass, selectClass } from "@/components/dashboard/FormField";
import { idleState, type ActionState } from "@/lib/formState";
import { addCustomMatch } from "./actions";

const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

// Hand-made fixture: the organizer picks home vs away (and optionally the
// group), with a free-text round label such as "Semi-final".
export function AddMatchCard({
  tournamentId,
  entries,
  showGroup,
}: {
  tournamentId: string;
  entries: { id: string; name: string }[];
  showGroup: boolean;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    addCustomMatch,
    idleState
  );
  const [home, setHome] = useState("");
  const [away, setAway] = useState("");

  const sorted = [...entries].sort((a, b) => a.name.localeCompare(b.name));
  const canSubmit =
    /^[0-9a-f-]{36}$/.test(home) &&
    /^[0-9a-f-]{36}$/.test(away) &&
    home !== away;

  return (
    <form action={action} className="border border-line bg-surface p-5">
      <input type="hidden" name="tournamentId" value={tournamentId} readOnly />
      <h2 className="font-semibold">Add a match by hand</h2>
      <p className="mt-1 max-w-xl text-sm text-ink-2">
        Pick who plays whom. Repeated round labels (for example
        &quot;Semi-final&quot;) are collected into the same round.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Home" htmlFor="cmHome">
          <select
            id="cmHome"
            name="home"
            value={home}
            onChange={(e) => setHome(e.target.value)}
            className={`${selectClass} mt-1.5`}
          >
            <option value="">Choose…</option>
            {sorted.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Away" htmlFor="cmAway">
          <select
            id="cmAway"
            name="away"
            value={away}
            onChange={(e) => setAway(e.target.value)}
            className={`${selectClass} mt-1.5`}
          >
            <option value="">Choose…</option>
            {sorted.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="Round label"
          htmlFor="cmLabel"
          hint="e.g. Semi-final, Group A matchday 2"
        >
          <input
            id="cmLabel"
            name="label"
            type="text"
            maxLength={80}
            placeholder="Custom match"
            className={`${inputClass} mt-1.5`}
          />
        </Field>
        {showGroup && (
          <Field label="Group (optional)" htmlFor="cmGroup" hint="Leave empty for knockout">
            <select
              id="cmGroup"
              name="group"
              defaultValue=""
              className={`${selectClass} mt-1.5`}
            >
              <option value="">None</option>
              {LETTERS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Button type="submit" variant="accent" disabled={pending || !canSubmit}>
          {pending ? "Adding..." : "Add match"}
        </Button>
        {home !== "" && home === away && (
          <p className="text-xs text-danger">Pick two different teams.</p>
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
