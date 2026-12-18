"use client";

import { inputClass, Field } from "@/components/dashboard/FormField";
import {
  ACCOUNT_TYPES,
  CURRENCIES,
  MAX_PAYMENT_METHODS,
  parsePaymentMethods,
} from "@/lib/tournamentValidation";

type PaymentKey =
  | "entryFee"
  | "entryFeeCurrency"
  | "entryFeeNotes"
  | "paymentRequired"
  | "paymentBeforeApproval"
  | "paymentMethods";

type PaymentValues = Record<PaymentKey, string>;
type PaymentErrors = Partial<Record<PaymentKey, string>>;
import { PAYMENT_METHODS } from "@/lib/entryMeta";

/**
 * Payment instructions section shared by the tournament create and edit
 * forms: Free/Paid requirement, fee + currency, organizer payment methods
 * (bKash / Nagad / Rocket / bank transfer / other) with account details,
 * extra notes, and the "payment required before approval" flag. Only rows
 * the organizer fills in are ever stored or displayed.
 */
export function PaymentInstructionsFields({
  values,
  set,
  errors,
}: {
  values: PaymentValues;
  set: (key: PaymentKey, value: string) => void;
  errors: PaymentErrors;
}) {
  const rows = parsePaymentMethods(values.paymentMethods);
  const paid = values.paymentRequired === "paid";

  function updateRows(next: typeof rows) {
    set("paymentMethods", JSON.stringify(next));
  }

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="text-xs font-semibold uppercase tracking-widest text-muted">
          Payment requirement
        </legend>
        <div className="mt-2 flex gap-4">
          {[
            { value: "free", label: "Free" },
            { value: "paid", label: "Paid" },
          ].map((opt) => (
            <label key={opt.value} className="flex items-center gap-2 text-sm text-ink">
              <input
                type="radio"
                name="paymentRequired"
                value={opt.value}
                checked={values.paymentRequired === opt.value}
                onChange={() => set("paymentRequired", opt.value)}
              />
              {opt.label}
            </label>
          ))}
        </div>
      </fieldset>

      {paid && (
        <>
          <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
            <Field label="Registration fee" htmlFor="entryFee" error={errors.entryFee}>
              <input
                id="entryFee"
                name="entryFee"
                type="text"
                inputMode="decimal"
                maxLength={10}
                value={values.entryFee}
                onChange={(e) => set("entryFee", e.target.value)}
                className={inputClass}
                placeholder="1000"
              />
            </Field>
            <Field label="Currency" htmlFor="entryFeeCurrency" error={errors.entryFeeCurrency}>
              <select
                id="entryFeeCurrency"
                name="entryFeeCurrency"
                value={values.entryFeeCurrency}
                onChange={(e) => set("entryFeeCurrency", e.target.value)}
                className={`${inputClass} kh-select`}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-muted">
              Payment methods
            </p>
            <p className="mt-1 text-xs text-muted">
              Only the methods you fill in are shown to participants. Leave the
              section empty to show nothing.
            </p>
            {errors.paymentMethods && (
              <p role="alert" className="mt-1 text-xs text-danger">
                {errors.paymentMethods}
              </p>
            )}
            {rows.length > 0 && (
              <ul className="mt-3 space-y-3">
                {rows.map((m, i) => (
                  <li key={i} className="border border-line p-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Method" htmlFor={`pm-method-${i}`}>
                        <select
                          id={`pm-method-${i}`}
                          value={m.method}
                          onChange={(ev) =>
                            updateRows(rows.map((r, idx) => (idx === i ? { ...r, method: ev.target.value } : r)))
                          }
                          className={`${inputClass} kh-select`}
                        >
                          <option value="">Choose…</option>
                          {PAYMENT_METHODS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Account type" htmlFor={`pm-type-${i}`}>
                        <select
                          id={`pm-type-${i}`}
                          value={m.account_type}
                          onChange={(ev) =>
                            updateRows(rows.map((r, idx) => (idx === i ? { ...r, account_type: ev.target.value } : r)))
                          }
                          className={`${inputClass} kh-select`}
                        >
                          {ACCOUNT_TYPES.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <Field label="Recipient / account number" htmlFor={`pm-number-${i}`}>
                        <input
                          id={`pm-number-${i}`}
                          type="text"
                          maxLength={100}
                          value={m.number}
                          onChange={(ev) =>
                            updateRows(rows.map((r, idx) => (idx === i ? { ...r, number: ev.target.value } : r)))
                          }
                          className={inputClass}
                          placeholder="01XXX-XXXXXX"
                        />
                      </Field>
                      <Field label="Instructions (optional)" htmlFor={`pm-notes-${i}`}>
                        <input
                          id={`pm-notes-${i}`}
                          type="text"
                          maxLength={500}
                          value={m.instructions}
                          onChange={(ev) =>
                            updateRows(rows.map((r, idx) => (idx === i ? { ...r, instructions: ev.target.value } : r)))
                          }
                          className={inputClass}
                          placeholder="Send as Send Money, then note the TrxID"
                        />
                      </Field>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateRows(rows.filter((_, idx) => idx !== i))}
                      className="mt-3 border border-danger/40 px-2.5 py-1 text-xs font-semibold uppercase tracking-widest text-danger hover:bg-danger/5"
                    >
                      Remove method
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {rows.length < MAX_PAYMENT_METHODS && (
              <button
                type="button"
                onClick={() =>
                  updateRows([...rows, { method: "", number: "", account_type: "", instructions: "" }])
                }
                className="mt-3 border border-ink/20 px-3 py-1.5 text-xs font-semibold uppercase tracking-widest hover:bg-canvas"
              >
                Add payment method
              </button>
            )}
          </div>

          <label className="flex items-start gap-2 text-sm text-ink">
            <input
              type="checkbox"
              name="paymentBeforeApproval"
              value="1"
              checked={values.paymentBeforeApproval === "1"}
              onChange={(e) => set("paymentBeforeApproval", e.target.checked ? "1" : "")}
              className="mt-0.5"
            />
            Payment is required before a registration is approved
          </label>
        </>
      )}

      <Field
        label="Fee notes / additional instructions (optional)"
        htmlFor="entryFeeNotes"
        error={errors.entryFeeNotes}
        hint="Add context like payment deadlines. Account numbers belong in the Payment methods list above."
      >
        <textarea
          id="entryFeeNotes"
          name="entryFeeNotes"
          rows={2}
          maxLength={500}
          value={values.entryFeeNotes}
          onChange={(e) => set("entryFeeNotes", e.target.value)}
          className={inputClass}
        />
      </Field>

      {!paid && <input type="hidden" name="entryFee" value="" />}
      {!paid && <input type="hidden" name="entryFeeCurrency" value={values.entryFeeCurrency} />}
    </div>
  );
}
