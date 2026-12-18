"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/Button";
import { Field, inputClass, textareaClass, selectClass } from "@/components/dashboard/FormField";
import {
  emptyResultInput,
  idleResultState,
  normalizeResult,
  type ResultErrors,
  type ResultInput,
} from "@/lib/resultRules";
import { editResult, submitResult } from "./actions";

export function ResultForm({
  tournamentId,
  matchId,
  sport,
  isKnockout,
  homeName,
  awayName,
  initial,
  editMode,
}: {
  tournamentId: string;
  matchId: string;
  sport: string;
  isKnockout: boolean;
  homeName: string;
  awayName: string;
  /** Existing saved result, so the organiser can correct it in place. */
  initial?: ResultInput | null;
  editMode?: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    editMode ? editResult : submitResult,
    idleResultState
  );
  const [v, setV] = useState<ResultInput>(initial ?? emptyResultInput);
  const [errors, setErrors] = useState<ResultErrors>({});

  // Mirror server-side errors into this form's local state during render
  // (React's "adjust state when a prop changes" pattern — no effect needed).
  const [prevServerState, setPrevServerState] = useState(state);
  if (prevServerState !== state) {
    setPrevServerState(state);
    if (Object.keys(state.errors).length > 0) setErrors(state.errors);
  }

  function set<K extends keyof ResultInput>(key: K, value: ResultInput[K]) {
    setV((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key as string]) return prev;
      const rest = { ...prev };
      delete rest[key as string];
      return rest;
    });
  }

  function setGame(i: number, side: "home" | "away", value: string) {
    setV((prev) => ({
      ...prev,
      games: prev.games.map((g, idx) => (idx === i ? { ...g, [side]: value } : g)),
    }));
    setErrors((prev) => {
      if (!prev.games) return prev;
      const rest = { ...prev };
      delete rest.games;
      return rest;
    });
  }

  function checkBeforeSubmit(e: { preventDefault: () => void }) {
    const found = normalizeResult(sport, isKnockout, v);
    if (!found.ok) {
      e.preventDefault();
      setErrors(found.errors);
    }
  }

  const level =
    sport === "football" &&
    v.homeScore.trim() !== "" &&
    v.homeScore.trim() === v.awayScore.trim();

  return (
    <form action={formAction} onSubmit={checkBeforeSubmit} noValidate className="space-y-6">
      <input type="hidden" name="tournamentId" value={tournamentId} />
      <input type="hidden" name="matchId" value={matchId} />

      <Field label="What happened?" htmlFor="mode" error={errors.mode}>
        <select
          id="mode"
          name="mode"
          value={v.mode}
          onChange={(e) => set("mode", e.target.value)}
          className={`${selectClass} sm:max-w-xs`}
        >
          <option value="played">The match was played</option>
          <option value="walkover">Walkover (one side did not play)</option>
        </select>
      </Field>

      {v.mode === "walkover" ? (
        <Field label="Which side wins?" htmlFor="walkoverWinner" error={errors.walkoverWinner}>
          <select
            id="walkoverWinner"
            name="walkoverWinner"
            value={v.walkoverWinner}
            onChange={(e) => set("walkoverWinner", e.target.value)}
            className={`${selectClass} sm:max-w-xs`}
          >
            <option value="">Choose...</option>
            <option value="home">{homeName}</option>
            <option value="away">{awayName}</option>
          </select>
        </Field>
      ) : sport === "football" ? (
        <div className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={`${homeName} goals`} htmlFor="homeScore" error={errors.homeScore}>
              <input
                id="homeScore"
                name="homeScore"
                type="text"
                inputMode="numeric"
                value={v.homeScore}
                onChange={(e) => set("homeScore", e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label={`${awayName} goals`} htmlFor="awayScore" error={errors.awayScore}>
              <input
                id="awayScore"
                name="awayScore"
                type="text"
                inputMode="numeric"
                value={v.awayScore}
                onChange={(e) => set("awayScore", e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              name="extraTime"
              checked={v.extraTime}
              onChange={(e) => set("extraTime", e.target.checked)}
            />
            Decided after extra time
          </label>
          {isKnockout && level && (
            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                label={`${homeName} penalties`}
                htmlFor="penHome"
                error={errors.penHome}
                hint="The score is level, so enter the penalty shootout."
              >
                <input
                  id="penHome"
                  name="penHome"
                  type="text"
                  inputMode="numeric"
                  value={v.penHome}
                  onChange={(e) => set("penHome", e.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label={`${awayName} penalties`} htmlFor="penAway" error={errors.penAway}>
                <input
                  id="penAway"
                  name="penAway"
                  type="text"
                  inputMode="numeric"
                  value={v.penAway}
                  onChange={(e) => set("penAway", e.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>
          )}
        </div>
      ) : sport === "cricket" ? (
        <div className="space-y-5">
          <Field label="Result" htmlFor="cricketOutcome" error={errors.cricketOutcome}>
            <select
              id="cricketOutcome"
              name="cricketOutcome"
              value={v.cricketOutcome}
              onChange={(e) => set("cricketOutcome", e.target.value)}
              className={`${selectClass} sm:max-w-md`}
            >
              <option value="">Choose...</option>
              <option value="home_win">{homeName} won</option>
              <option value="away_win">{awayName} won</option>
              {!isKnockout && <option value="tie">Tie</option>}
              {!isKnockout && <option value="no_result">No result</option>}
            </select>
          </Field>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field label={`${homeName} runs (optional)`} htmlFor="homeRuns" error={errors.homeRuns}>
              <input
                id="homeRuns"
                name="homeRuns"
                type="text"
                inputMode="numeric"
                value={v.homeRuns}
                onChange={(e) => set("homeRuns", e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label={`${awayName} runs (optional)`} htmlFor="awayRuns" error={errors.awayRuns}>
              <input
                id="awayRuns"
                name="awayRuns"
                type="text"
                inputMode="numeric"
                value={v.awayRuns}
                onChange={(e) => set("awayRuns", e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Margin (optional)" htmlFor="margin" error={errors.margin}>
              <input
                id="margin"
                name="margin"
                type="text"
                maxLength={100}
                placeholder="by 5 wickets"
                value={v.margin}
                onChange={(e) => set("margin", e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <fieldset>
            <legend className="text-sm font-semibold">Game scores (best of three)</legend>
            <p className="mt-0.5 text-xs text-muted">
              {homeName} first, {awayName} second. A game is won at 21 with a 2-point lead, up to 30-29.
            </p>
            <div className="mt-3 space-y-3">
              {v.games.map((g, i) => (
                <div key={i} className="flex items-center gap-3">
                  <span className="w-16 text-sm font-semibold">Game {i + 1}</span>
                  <input
                    name={`g${i + 1}Home`}
                    aria-label={`Game ${i + 1}, ${homeName}`}
                    type="text"
                    inputMode="numeric"
                    value={g.home}
                    onChange={(e) => setGame(i, "home", e.target.value)}
                    className={`${inputClass} w-24`}
                  />
                  <span className="text-muted">–</span>
                  <input
                    name={`g${i + 1}Away`}
                    aria-label={`Game ${i + 1}, ${awayName}`}
                    type="text"
                    inputMode="numeric"
                    value={g.away}
                    onChange={(e) => setGame(i, "away", e.target.value)}
                    className={`${inputClass} w-24`}
                  />
                </div>
              ))}
            </div>
            {errors.games && (
              <p role="alert" className="mt-2 text-sm text-danger">
                {errors.games}
              </p>
            )}
          </fieldset>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              name="retired"
              checked={v.retired}
              onChange={(e) => set("retired", e.target.checked)}
            />
            A player retired during the match
          </label>
          {v.retired && (
            <Field label="Who retired?" htmlFor="retiredSide" error={errors.retiredSide}>
              <select
                id="retiredSide"
                name="retiredSide"
                value={v.retiredSide}
                onChange={(e) => set("retiredSide", e.target.value)}
                className={`${selectClass} sm:max-w-xs`}
              >
                <option value="">Choose...</option>
                <option value="home">{homeName}</option>
                <option value="away">{awayName}</option>
              </select>
            </Field>
          )}
        </div>
      )}

      <Field label="Notes (optional)" htmlFor="notes" error={errors.notes}>
        <textarea
          id="notes"
          name="notes"
          rows={2}
          maxLength={500}
          value={v.notes}
          onChange={(e) => set("notes", e.target.value)}
          className={textareaClass}
        />
      </Field>

      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`text-sm font-semibold ${state.ok ? "text-success" : "text-danger"}`}
        >
          {state.message}
        </p>
      )}

      <div className="flex flex-wrap gap-2 border-t border-line pt-5">
        {editMode ? (
          <Button key="save" type="submit" name="intent" value="edit" variant="accent" disabled={pending}>
            {pending ? "Saving..." : "Save changes"}
          </Button>
        ) : (
          <>
            <Button key="save" type="submit" name="intent" value="save" variant="secondary" disabled={pending}>
              {pending ? "Saving..." : "Save for review"}
            </Button>
            <Button key="confirm" type="submit" name="intent" value="confirm" variant="accent" disabled={pending}>
              Save and confirm
            </Button>
          </>
        )}
      </div>
      {editMode ? (
        <p className="text-xs text-muted">
          The corrected result replaces the saved one — nothing is duplicated. It goes
          back to &quot;waiting for confirmation&quot;; confirm it from the review panel below.
          A confirmed result must be reopened before it can be edited.
        </p>
      ) : (
        <p className="text-xs text-muted">
          &quot;Save and confirm&quot; makes the result official straight away and is only
          available to the tournament owner or manager. Everyone else uses &quot;Save for review&quot;.
        </p>
      )}
    </form>
  );
}
