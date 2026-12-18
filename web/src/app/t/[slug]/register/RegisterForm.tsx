"use client";

import { useActionState } from "react";
import { inputClass, Field } from "@/components/dashboard/FormField";
import { Button } from "@/components/Button";
import {
  submitRegistration,
  type RegistrationFormState,
} from "./actions";

const initialRegistrationState: RegistrationFormState = {
  ok: false,
  message: "",
  errors: {},
};

export function RegisterForm({
  tournamentId,
  slug,
  participantType,
  accountEmail,
  waitlist,
}: {
  tournamentId: string;
  slug: string;
  participantType: string;
  accountEmail: string;
  waitlist: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    submitRegistration,
    initialRegistrationState
  );
  const e = state.errors;

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <input type="hidden" name="tournamentId" value={tournamentId} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="participantType" value={participantType} />

      <p className="text-sm text-ink-2">
        Registering as{" "}
        <span className="font-semibold text-ink">{accountEmail}</span>. Your
        registration is linked to this account.
      </p>

      {participantType === "team" && (
        <>
          <Field label="Team name" htmlFor="teamName" error={e.teamName}>
            <input
              id="teamName"
              name="teamName"
              type="text"
              required
              maxLength={120}
              autoComplete="organization"
              disabled={pending}
              className={inputClass}
              placeholder="Dhaka Dragons"
            />
          </Field>
          <Field label="Captain name" htmlFor="managerName" error={e.managerName}>
            <input
              id="managerName"
              name="managerName"
              type="text"
              required
              maxLength={120}
              autoComplete="name"
              disabled={pending}
              className={inputClass}
              placeholder="Full name"
            />
          </Field>
          <Field label="Captain phone" htmlFor="managerPhone" error={e.managerPhone}>
            <input
              id="managerPhone"
              name="managerPhone"
              type="tel"
              required
              maxLength={30}
              inputMode="tel"
              autoComplete="tel"
              disabled={pending}
              className={inputClass}
              placeholder="01XXX-XXXXXX"
            />
          </Field>
        </>
      )}

      {participantType !== "team" && (
        <>
          <Field
            label={participantType === "pair" ? "Player 1 name" : "Player name"}
            htmlFor="p1Name"
            error={e.p1Name}
          >
            <input
              id="p1Name"
              name="p1Name"
              type="text"
              required
              maxLength={120}
              autoComplete="name"
              disabled={pending}
              className={inputClass}
              placeholder="Full name"
            />
          </Field>
          <Field
            label={participantType === "pair" ? "Player 1 phone" : "Contact phone"}
            htmlFor="p1Phone"
            error={e.p1Phone}
          >
            <input
              id="p1Phone"
              name="p1Phone"
              type="tel"
              required
              maxLength={30}
              inputMode="tel"
              autoComplete="tel"
              disabled={pending}
              className={inputClass}
              placeholder="01XXX-XXXXXX"
            />
          </Field>
        </>
      )}

      {participantType === "pair" && (
        <>
          <Field label="Player 2 name" htmlFor="p2Name" error={e.p2Name}>
            <input
              id="p2Name"
              name="p2Name"
              type="text"
              required
              maxLength={120}
              disabled={pending}
              className={inputClass}
              placeholder="Full name"
            />
          </Field>
          <Field label="Player 2 phone" htmlFor="p2Phone" error={e.p2Phone}>
            <input
              id="p2Phone"
              name="p2Phone"
              type="tel"
              required
              maxLength={30}
              inputMode="tel"
              disabled={pending}
              className={inputClass}
              placeholder="01XXX-XXXXXX"
            />
          </Field>
        </>
      )}

      {state.message && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending
          ? "Submitting…"
          : waitlist
            ? "Join the waitlist"
            : "Submit registration"}
      </Button>

      <p className="text-xs text-muted">
        Phone numbers are shared with the organizer only and never shown
        publicly. Entry fees (if any) are paid to the organizer — KHELAYON does
        not process payments.
      </p>
    </form>
  );
}
