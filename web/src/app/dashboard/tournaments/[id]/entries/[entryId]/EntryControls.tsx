"use client";

import { useActionState } from "react";
import { Button } from "@/components/Button";
import { Field, selectClass } from "@/components/dashboard/FormField";
import { ASSIGNABLE_STATUSES, STATUS_LABELS } from "@/lib/entryMeta";
import { idleState, type ActionState } from "@/lib/formState";
import { setPaymentOverride, updateEntryStatus } from "./actions";

function Message({ state }: { state: ActionState }) {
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

export function StatusForm({
  tournamentId,
  entryId,
  status,
}: {
  tournamentId: string;
  entryId: string;
  status: string;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    updateEntryStatus,
    idleState
  );
  return (
    <form action={formAction}>
      <input type="hidden" name="tournamentId" value={tournamentId} />
      <input type="hidden" name="entryId" value={entryId} />
      <Field label="Entry status" htmlFor="status">
        <div className="flex flex-wrap gap-2">
          <select
            id="status"
            name="status"
            defaultValue={status}
            className={`${selectClass} sm:max-w-xs`}
          >
            {ASSIGNABLE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving..." : "Update status"}
          </Button>
        </div>
      </Field>
      <Field
        label="Rejection reason (optional)"
        htmlFor="reason"
        hint="Saved when you reject the entry, and shown to nobody but organizers. Cleared for other statuses."
      >
        <input
          id="reason"
          name="reason"
          type="text"
          maxLength={500}
          className={selectClass + " sm:max-w-md"}
          placeholder="e.g. incomplete player list"
        />
      </Field>
      <Message state={state} />
    </form>
  );
}

export function OverrideForm({
  tournamentId,
  entryId,
  override,
}: {
  tournamentId: string;
  entryId: string;
  override: string | null;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    setPaymentOverride,
    idleState
  );
  return (
    <form action={formAction}>
      <input type="hidden" name="tournamentId" value={tournamentId} />
      <input type="hidden" name="entryId" value={entryId} />
      <Field
        label="Payment flag"
        htmlFor="override"
        hint="Waive the fee, or mark the payment as disputed. Normally leave this unset."
      >
        <div className="flex flex-wrap gap-2">
          <select
            id="override"
            name="override"
            defaultValue={override ?? "none"}
            className={`${selectClass} sm:max-w-xs`}
          >
            <option value="none">No flag</option>
            <option value="waived">Fee waived</option>
            <option value="disputed">Payment disputed</option>
          </select>
          <Button type="submit" variant="secondary" disabled={pending}>
            {pending ? "Saving..." : "Save flag"}
          </Button>
        </div>
      </Field>
      <Message state={state} />
    </form>
  );
}
