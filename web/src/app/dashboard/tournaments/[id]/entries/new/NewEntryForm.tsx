"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/Button";
import { Field, inputClass, textareaClass, selectClass } from "@/components/dashboard/FormField";
import { addEntry } from "./actions";
import { INITIAL_STATUSES, STATUS_LABELS } from "@/lib/entryMeta";
import {
  emptyEntryValues,
  validateEntry,
  type EntryFieldErrors,
  type EntryFormState,
  type EntryFormValues,
} from "@/lib/entryValidation";

const initialState: EntryFormState = { errors: {}, message: "" };

export function NewEntryForm({
  tournamentId,
  participantType,
}: {
  tournamentId: string;
  participantType: string;
}) {
  const [state, formAction, pending] = useActionState(addEntry, initialState);
  const [values, setValues] = useState<EntryFormValues>(emptyEntryValues);
  const [errors, setErrors] = useState<EntryFieldErrors>({});

  // Mirror server-side errors into this form's local state during render
  // (React's "adjust state when a prop changes" pattern — no effect needed).
  const [prevServerState, setPrevServerState] = useState(state);
  if (prevServerState !== state) {
    setPrevServerState(state);
    if (Object.keys(state.errors).length > 0) setErrors(state.errors);
  }

  function set(key: keyof EntryFormValues, value: string) {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const rest = { ...prev };
      delete rest[key];
      return rest;
    });
  }

  function checkBeforeSubmit(e: { preventDefault: () => void }) {
    const found = validateEntry(participantType, values);
    if (Object.keys(found).length > 0) {
      e.preventDefault();
      setErrors(found);
    }
  }

  return (
    <form action={formAction} onSubmit={checkBeforeSubmit} noValidate className="space-y-8">
      <input type="hidden" name="tournamentId" value={tournamentId} />

      {participantType === "team" && (
        <div className="space-y-6">
          <Field label="Team name" htmlFor="teamName" error={errors.teamName}>
            <input
              id="teamName"
              name="teamName"
              type="text"
              maxLength={120}
              value={values.teamName}
              onChange={(e) => set("teamName", e.target.value)}
              className={inputClass}
            />
          </Field>
          <div className="grid gap-6 sm:grid-cols-2">
            <Field
              label="Team manager (optional)"
              htmlFor="managerName"
              error={errors.managerName}
            >
              <input
                id="managerName"
                name="managerName"
                type="text"
                maxLength={120}
                value={values.managerName}
                onChange={(e) => set("managerName", e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field
              label="Manager phone (optional)"
              htmlFor="managerPhone"
              error={errors.managerPhone}
              hint="Only organizers can see phone numbers."
            >
              <input
                id="managerPhone"
                name="managerPhone"
                type="tel"
                value={values.managerPhone}
                onChange={(e) => set("managerPhone", e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
        </div>
      )}

      {participantType !== "team" && (
        <div className="space-y-6">
          <div className="grid gap-6 sm:grid-cols-2">
            <Field
              label={participantType === "pair" ? "Player 1" : "Player name"}
              htmlFor="p1Name"
              error={errors.p1Name}
            >
              <input
                id="p1Name"
                name="p1Name"
                type="text"
                maxLength={120}
                value={values.p1Name}
                onChange={(e) => set("p1Name", e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field
              label="Phone (optional)"
              htmlFor="p1Phone"
              error={errors.p1Phone}
              hint="Only organizers can see phone numbers."
            >
              <input
                id="p1Phone"
                name="p1Phone"
                type="tel"
                value={values.p1Phone}
                onChange={(e) => set("p1Phone", e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
          {participantType === "pair" && (
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label="Player 2" htmlFor="p2Name" error={errors.p2Name}>
                <input
                  id="p2Name"
                  name="p2Name"
                  type="text"
                  maxLength={120}
                  value={values.p2Name}
                  onChange={(e) => set("p2Name", e.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Phone (optional)" htmlFor="p2Phone" error={errors.p2Phone}>
                <input
                  id="p2Phone"
                  name="p2Phone"
                  type="tel"
                  value={values.p2Phone}
                  onChange={(e) => set("p2Phone", e.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Starting status" htmlFor="status" error={errors.status}>
          <select
            id="status"
            name="status"
            value={values.status}
            onChange={(e) => set("status", e.target.value)}
            className={selectClass}
          >
            {INITIAL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Notes (optional)" htmlFor="notes" error={errors.notes}>
        <textarea
          id="notes"
          name="notes"
          rows={3}
          maxLength={500}
          value={values.notes}
          onChange={(e) => set("notes", e.target.value)}
          className={textareaClass}
        />
      </Field>

      {state.message && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {state.message}
        </p>
      )}

      <div className="flex items-center justify-between border-t border-line pt-6">
        <Link
          href={`/dashboard/tournaments/${tournamentId}/entries`}
          className="text-sm font-semibold underline"
        >
          Cancel
        </Link>
        <Button type="submit" variant="accent" disabled={pending}>
          {pending ? "Adding..." : "Add entry"}
        </Button>
      </div>
    </form>
  );
}
