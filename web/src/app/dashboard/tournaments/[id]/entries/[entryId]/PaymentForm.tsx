"use client";

import { useSyncExternalStore, useActionState, useState } from "react";
import { Button } from "@/components/Button";
import { Field, inputClass, selectClass } from "@/components/dashboard/FormField";
import { PAYMENT_METHODS } from "@/lib/entryMeta";
import {
  validatePayment,
  type PaymentFieldErrors,
  type PaymentFormState,
  type PaymentFormValues,
} from "@/lib/entryValidation";
import { recordPayment } from "./actions";

const initialState: PaymentFormState = { ok: false, message: "", errors: {} };

const blank: PaymentFormValues = {
  kind: "payment",
  amount: "",
  method: "cash",
  paidOn: "",
  reference: "",
  notes: "",
};

// No-op subscription: "today" changes only across midnight, so re-renders
// from other updates are enough to pick it up.
function subscribeNoop() {
  return () => {};
}

export function PaymentForm({
  tournamentId,
  entryId,
  currency,
}: {
  tournamentId: string;
  entryId: string;
  currency: string;
}) {
  const [state, formAction, pending] = useActionState(recordPayment, initialState);
  const [values, setValues] = useState<PaymentFormValues>(blank);
  const [errors, setErrors] = useState<PaymentFieldErrors>({});

  // "Today" in the browser's own timezone, read as an external store so the
  // render stays pure and the server-rendered HTML stays consistent.
  const today = useSyncExternalStore(
    subscribeNoop,
    () => new Date().toLocaleDateString("en-CA"),
    () => ""
  );

  // Mirror server-side state into this form during render (React's
  // "adjust state when a prop changes" pattern — no effect needed).
  const [prevServerState, setPrevServerState] = useState(state);
  if (prevServerState !== state) {
    setPrevServerState(state);
    if (Object.keys(state.errors).length > 0) setErrors(state.errors);
    if (state.ok) {
      setValues({ ...blank });
      setErrors({});
    }
  }

  function set(key: keyof PaymentFormValues, value: string) {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const rest = { ...prev };
      delete rest[key];
      return rest;
    });
  }

  function checkBeforeSubmit(e: { preventDefault: () => void }) {
    const found = validatePayment({ ...values, paidOn: values.paidOn || today });
    if (Object.keys(found).length > 0) {
      e.preventDefault();
      setErrors(found);
    }
  }

  return (
    <form action={formAction} onSubmit={checkBeforeSubmit} noValidate className="space-y-5">
      <input type="hidden" name="tournamentId" value={tournamentId} />
      <input type="hidden" name="entryId" value={entryId} />

      <div className="grid gap-5 sm:grid-cols-4">
        <Field label="Type" htmlFor="kind" error={errors.kind}>
          <select
            id="kind"
            name="kind"
            value={values.kind}
            onChange={(e) => set("kind", e.target.value)}
            className={selectClass}
          >
            <option value="payment">Payment received</option>
            <option value="refund">Refund given</option>
          </select>
        </Field>
        <Field label={`Amount (${currency})`} htmlFor="amount" error={errors.amount}>
          <input
            id="amount"
            name="amount"
            type="text"
            inputMode="decimal"
            value={values.amount}
            onChange={(e) => set("amount", e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Method" htmlFor="method" error={errors.method}>
          <select
            id="method"
            name="method"
            value={values.method}
            onChange={(e) => set("method", e.target.value)}
            className={selectClass}
          >
            {PAYMENT_METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date" htmlFor="paidOn" error={errors.paidOn}>
          <input
            id="paidOn"
            name="paidOn"
            type="date"
            value={values.paidOn || today}
            onChange={(e) => set("paidOn", e.target.value)}
            className={inputClass}
          />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label="Transaction reference (optional)"
          htmlFor="reference"
          error={errors.reference}
          hint="A transaction ID only. Never enter card, bank or wallet account numbers."
        >
          <input
            id="reference"
            name="reference"
            type="text"
            maxLength={100}
            value={values.reference}
            onChange={(e) => set("reference", e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Notes (optional)" htmlFor="payNotes" error={errors.notes}>
          <input
            id="payNotes"
            name="notes"
            type="text"
            maxLength={300}
            value={values.notes}
            onChange={(e) => set("notes", e.target.value)}
            className={inputClass}
          />
        </Field>
      </div>

      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`text-sm font-semibold ${state.ok ? "text-success" : "text-danger"}`}
        >
          {state.message}
        </p>
      )}

      <Button type="submit" variant="accent" disabled={pending}>
        {pending ? "Recording..." : "Record"}
      </Button>
    </form>
  );
}
