"use client";

import { useActionState } from "react";
import { Button } from "@/components/Button";
import type { ActionState } from "@/lib/formState";
import {
  AWARD_KEYS,
  AWARD_LABELS,
  STATISTICS_BACKED_AWARDS,
  type AwardCandidateRow,
  type AwardKey,
} from "@/lib/playerStats";
import { reassignPlayer, setAward } from "./actions";

type AwardRow = {
  award_key: string;
  winner_player_id: string | null;
  selection_source: string;
  notes: string | null;
  confirmed: boolean;
};

type PlayerOption = { player_id: string; player_name: string; team_name: string };

const idle: ActionState = { ok: false, message: "" };

function Msg({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return (
    <p
      role="status"
      className={`mt-2 text-sm font-semibold ${state.ok ? "text-ink-2" : "text-red-700"}`}
    >
      {state.message}
    </p>
  );
}

export function AwardsPanel({
  tournamentId,
  players,
  candidates,
  awards,
  teams,
}: {
  tournamentId: string;
  players: PlayerOption[];
  candidates: AwardCandidateRow[];
  awards: AwardRow[];
  teams: { id: string; name: string }[];
}) {
  const [awardState, awardAction, awardPending] = useActionState<ActionState, FormData>(
    setAward,
    idle
  );
  const [moveState, moveAction, movePending] = useActionState<ActionState, FormData>(
    reassignPlayer,
    idle
  );

  const byKey = new Map(awards.map((a) => [a.award_key, a]));

  return (
    <div className="space-y-10">
      <section aria-labelledby="awards-heading">
        <h2 id="awards-heading" className="font-display text-xl font-extrabold uppercase tracking-wide">
          Tournament awards
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-ink-2">
          Candidates marked below are calculated from the recorded events of finished
          matches. Nothing is awarded until you confirm a winner; picking anyone outside
          the candidate list is recorded as an organizer choice. Only confirmed awards
          appear on the public page.
        </p>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          {AWARD_KEYS.map((key) => {
            const current = byKey.get(key);
            const cands = candidates.filter((c) => c.award_key === key);
            const hasDataCandidates = STATISTICS_BACKED_AWARDS.includes(key);
            return (
              <form
                key={key}
                action={awardAction}
                className="border border-line bg-surface p-5"
              >
                <input type="hidden" name="tournamentId" value={tournamentId} />
                <input type="hidden" name="awardKey" value={key} />
                <h3 className="font-semibold">{AWARD_LABELS[key as AwardKey]}</h3>

                <p className="mt-1 text-xs text-ink-2">
                  {current?.winner_player_id
                    ? current.confirmed
                      ? `Confirmed: ${
                          players.find((p) => p.player_id === current.winner_player_id)
                            ?.player_name ?? "—"
                        } (${current.selection_source === "statistics" ? "statistics" : "organizer choice"})`
                      : `Selected, not confirmed: ${
                          players.find((p) => p.player_id === current.winner_player_id)
                            ?.player_name ?? "—"
                        }`
                    : "No winner yet."}
                </p>

                {hasDataCandidates && cands.length === 0 && (
                  <p className="mt-2 text-xs text-muted">
                    No candidates — the recorded data does not support this award yet.
                  </p>
                )}
                {cands.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-ink-2">
                    {cands.map((c) => (
                      <li key={c.player_id}>
                        <span className="font-semibold">{c.player_name}</span> · {c.team_name} —{" "}
                        {c.basis}
                      </li>
                    ))}
                  </ul>
                )}

                <label className="mt-3 block text-xs font-semibold text-muted">
                  Winner
                  <select
                    name="playerId"
                    defaultValue={current?.winner_player_id ?? ""}
                    className="mt-1 w-full rounded-sm border border-line bg-canvas px-3 py-2 text-sm"
                  >
                    <option value="">— clear / none —</option>
                    {cands.length > 0 && (
                      <optgroup label="Calculated candidates">
                        {cands.map((c) => (
                          <option key={c.player_id} value={c.player_id}>
                            {c.player_name} ({c.team_name}) — {c.basis}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Organizer choice (override)">
                      {players.map((p) => (
                        <option key={p.player_id} value={p.player_id}>
                          {p.player_name} ({p.team_name})
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </label>

                <label className="mt-2 block text-xs font-semibold text-muted">
                  Note (optional)
                  <input
                    name="notes"
                    maxLength={200}
                    defaultValue={current?.notes ?? ""}
                    className="mt-1 w-full rounded-sm border border-line bg-canvas px-3 py-2 text-sm"
                  />
                </label>

                <label className="mt-2 flex items-center gap-2 text-xs font-semibold text-muted">
                  <input
                    type="checkbox"
                    name="confirm"
                    value="1"
                    defaultChecked={current?.confirmed ?? false}
                  />
                  Confirmed (shows on the public page)
                </label>

                <div className="mt-3 flex flex-wrap gap-2">
                  <Button type="submit" variant="secondary" disabled={awardPending}>
                    {awardPending ? "Saving…" : "Save winner"}
                  </Button>
                </div>
                <Msg state={awardState} />
              </form>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="corrections-heading">
        <h2 id="corrections-heading" className="font-display text-xl font-extrabold uppercase tracking-wide">
          Correct a player’s team
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-ink-2">
          If a player was registered under the wrong team, move them here. Statistics are
          recalculated from the match records — nothing is duplicated. The move is written
          to the audit log.
        </p>
        <form
          action={moveAction}
          className="mt-4 flex flex-wrap items-end gap-3 border border-line bg-surface p-5"
        >
          <input type="hidden" name="tournamentId" value={tournamentId} />
          <label className="block text-xs font-semibold text-muted">
            Player
            <select
              name="playerId"
              required
              className="mt-1 block w-56 rounded-sm border border-line bg-canvas px-3 py-2 text-sm"
            >
              {players.map((p) => (
                <option key={p.player_id} value={p.player_id}>
                  {p.player_name} ({p.team_name})
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-muted">
            Move to team
            <select
              name="teamId"
              required
              className="mt-1 block w-56 rounded-sm border border-line bg-canvas px-3 py-2 text-sm"
            >
              {teams.map((tm) => (
                <option key={tm.id} value={tm.id}>
                  {tm.name}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="secondary" disabled={movePending}>
            {movePending ? "Moving…" : "Move player"}
          </Button>
          <Msg state={moveState} />
        </form>
      </section>
    </div>
  );
}
