"use client";

import { useActionState, useMemo, useState } from "react";
import { Button } from "@/components/Button";
import { Field, inputClass, textareaClass } from "@/components/dashboard/FormField";
import { idleState, type ActionState } from "@/lib/formState";
import {
  MAX_SQUAD_PASTE,
  markSquadDuplicates,
  parseSquadPaste,
} from "@/lib/squadBulk";
import { addPlayer, bulkAddPlayers, setPlayerActive } from "./squadActions";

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
      <BulkPasteSection
        tournamentId={tournamentId}
        entryId={entryId}
        teamId={teamId}
        players={players}
      />
    </section>
  );
}

function BulkPasteSection({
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
  const [open, setOpen] = useState(false);
  const [paste, setPaste] = useState("");
  const [state, action, pending] = useActionState<ActionState, FormData>(
    bulkAddPlayers,
    idleState
  );

  const existing = useMemo(
    () =>
      players
        .filter((p) => p.is_active)
        .map((p) => ({ name: p.full_name, shirt: p.shirt_number })),
    [players]
  );
  const rows = useMemo(() => {
    const parsed = parseSquadPaste(paste);
    markSquadDuplicates(parsed, existing);
    return parsed;
  }, [paste, existing]);
  const hasErrors = rows.some((r) => r.errors.length > 0);
  const tooMany = rows.length > MAX_SQUAD_PASTE;
  const canSubmit = rows.length > 0 && !hasErrors && !tooMany;

  if (!open) {
    return (
      <div className="mt-4">
        <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
          Paste players...
        </Button>
      </div>
    );
  }

  return (
    <form action={action} className="mt-5 border border-line bg-surface p-4">
      <input type="hidden" name="tournamentId" value={tournamentId} readOnly />
      <input type="hidden" name="entryId" value={entryId} readOnly />
      <input type="hidden" name="teamId" value={teamId} readOnly />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Paste players</h3>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Close
        </Button>
      </div>
      <p className="mt-1 text-xs text-muted">
        One player per line: just the name, or name and shirt number separated
        by a tab (copy from a sheet) or a comma — &quot;Rahim, 10&quot;. Limit{" "}
        {MAX_SQUAD_PASTE} per paste. Nothing is saved until every line is valid.
      </p>
      <textarea
        name="players"
        value={paste}
        onChange={(e) => setPaste(e.target.value)}
        rows={8}
        spellCheck={false}
        placeholder={"Nadia Rahman\t10\nSara Islam\t7\nTanvir Ahmed"}
        className={`${textareaClass} mt-3 font-mono text-sm`}
      />
      {paste.trim() !== "" && (
        <div className="mt-3">
          <p
            className={`text-sm font-semibold ${
              tooMany || hasErrors ? "text-danger" : "text-success"
            }`}
          >
            {rows.length} player{rows.length === 1 ? "" : "s"} found
            {tooMany ? ` — over the ${MAX_SQUAD_PASTE} limit` : ""}
            {hasErrors && !tooMany ? " — some lines need fixing" : ""}
            {!hasErrors && !tooMany && rows.length > 0 ? " — all lines look good" : ""}
          </p>
          {hasErrors && (
            <ul className="mt-2 space-y-1 text-xs text-danger">
              {rows
                .filter((r) => r.errors.length > 0)
                .slice(0, 6)
                .map((r) => (
                  <li key={r.line}>
                    Line {r.line}: {r.errors.join(" ")}
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}
      <div className="mt-4 flex items-center gap-3">
        <Button type="submit" variant="accent" disabled={pending || !canSubmit}>
          {pending
            ? "Adding..."
            : `Add ${rows.length} player${rows.length === 1 ? "" : "s"}`}
        </Button>
        <Msg state={state} />
      </div>
    </form>
  );
}
