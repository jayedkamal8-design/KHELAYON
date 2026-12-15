"use client";

import { useActionState } from "react";
import { Button } from "@/components/Button";
import { Field, inputClass } from "@/components/dashboard/FormField";
import { idleState, type ActionState } from "@/lib/formState";
import { addPlayer, setPlayerActive } from "./squadActions";

export type SquadPlayer = {
  id: string;
  full_name: string;
  shirt_number: number | null;
  is_active: boolean;
};

function Msg({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={`mt-2 text-sm font-semibold ${state.ok ? "text-success" : "text-danger"}`}
    >
      {state.message}
    </p>
  );
}

function PlayerRow({
  p,
  tournamentId,
  entryId,
  teamId,
}: {
  p: SquadPlayer;
  tournamentId: string;
  entryId: string;
  teamId: string;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(setPlayerActive, idleState);
  return (
    <li className="flex flex-wrap items-center gap-3 border-b border-line py-2.5">
      <span className="w-10 text-right font-display text-xl font-extrabold tabular-nums">
        {p.shirt_number ?? ""}
      </span>
      <span className={`flex-1 font-medium ${p.is_active ? "" : "text-muted line-through"}`}>
        {p.full_name}
      </span>
      <form action={action}>
        <input type="hidden" name="tournamentId" value={tournamentId} />
        <input type="hidden" name="entryId" value={entryId} />
        <input type="hidden" name="teamId" value={teamId} />
        <input type="hidden" name="playerId" value={p.id} />
        <input type="hidden" name="active" value={p.is_active ? "false" : "true"} />
        <Button type="submit" variant="secondary" disabled={pending}>
          {p.is_active ? "Make inactive" : "Make active"}
        </Button>
      </form>
      <Msg state={state} />
    </li>
  );
}

export function SquadPanel({
  tournamentId,
  entryId,
  teamId,
  players,
}: {
  tournamentId: string;
  entryId: string;
  teamId: string;
  players: SquadPlayer[];
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addPlayer, idleState);
  return (
    <section aria-labelledby="squad">
      <h2 id="squad" className="text-xs font-semibold uppercase tracking-widest text-muted">
        Squad
      </h2>
      <p className="mt-1 max-w-xl text-xs text-muted">
        Players are needed to record who scored and who was carded. Players are
        never deleted, only made inactive, so past matches stay correct.
      </p>
      {players.length === 0 ? (
        <p className="mt-3 border-t border-ink/20 py-4 text-sm text-ink-2">No players added yet.</p>
      ) : (
        <ul className="mt-2 border-t border-ink/20">
          {players.map((p) => (
            <PlayerRow key={p.id} p={p} tournamentId={tournamentId} entryId={entryId} teamId={teamId} />
          ))}
        </ul>
      )}
      <form action={action} className="mt-5 grid gap-4 border border-line bg-surface p-4 sm:grid-cols-[1fr_8rem_auto] sm:items-end">
        <input type="hidden" name="tournamentId" value={tournamentId} />
        <input type="hidden" name="entryId" value={entryId} />
        <input type="hidden" name="teamId" value={teamId} />
        <Field label="Player name" htmlFor="squadName">
          <input id="squadName" name="name" type="text" maxLength={120} className={inputClass} />
        </Field>
        <Field label="Shirt no." htmlFor="squadShirt">
          <input id="squadShirt" name="shirt" type="text" inputMode="numeric" className={inputClass} />
        </Field>
        <Button type="submit" variant="accent" disabled={pending}>
          {pending ? "Adding..." : "Add player"}
        </Button>
        <div className="sm:col-span-3">
          <Msg state={state} />
        </div>
      </form>
    </section>
  );
}
