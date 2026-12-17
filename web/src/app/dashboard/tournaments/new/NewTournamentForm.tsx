"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/Button";
import { BannerStudio } from "@/components/dashboard/BannerStudio";
import { createTournament } from "./actions";
import {
  FIELD_STEP,
  emptyValues,
  validate,
  type CreateState,
  type FieldErrors,
  type FormValues,
} from "@/lib/tournamentValidation";
import {
  FORMATS,
  PARTICIPANT_LABELS,
  SPORTS,
  formatDate,
  formatFee,
  formatInfo,
  participantLabel,
  sportInfo,
  type ParticipantType,
} from "@/lib/tournamentMeta";

const initialState: CreateState = { errors: {}, message: "" };
const STEPS = ["Basics", "Rules and schedule", "Review"];

const inputClass =
  "h-11 w-full rounded-sm border border-line bg-surface px-3 text-base text-ink placeholder:text-muted focus:border-ink";
const textareaClass =
  "w-full rounded-sm border border-line bg-surface px-3 py-2 text-base text-ink placeholder:text-muted focus:border-ink";

function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-sm font-semibold">
        {label}
      </label>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      <div className="mt-1.5">{children}</div>
      {error && (
        <p id={`${htmlFor}-error`} role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function ChoiceCard({
  group,
  checked,
  onSelect,
  title,
  blurb,
  dot,
}: {
  group: string;
  checked: boolean;
  onSelect: () => void;
  title: string;
  blurb: string;
  dot?: string;
}) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-sm border p-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
        checked ? "border-ink bg-surface" : "border-line hover:border-ink/50"
      }`}
    >
      <input
        type="radio"
        name={group}
        checked={checked}
        onChange={onSelect}
        className="mt-1 accent-ink"
      />
      <span>
        <span className="flex items-center gap-2 font-semibold">
          {dot && <span aria-hidden className={`h-2.5 w-2.5 ${dot}`} />}
          {title}
        </span>
        <span className="mt-0.5 block text-sm text-muted">{blurb}</span>
      </span>
    </label>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-line py-3">
      <dt className="text-[11px] font-semibold uppercase tracking-widest text-muted">
        {label}
      </dt>
      <dd className="mt-1 whitespace-pre-line">{value || "Not set"}</dd>
    </div>
  );
}

export function NewTournamentForm({
  userId,
  organizerName,
}: {
  userId: string;
  organizerName: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    createTournament,
    initialState
  );
  const [step, setStep] = useState(1);
  const [values, setValues] = useState<FormValues>(emptyValues);
  const [errors, setErrors] = useState<FieldErrors>({});

  // If the server rejects something, show the errors and jump to that step.
  useEffect(() => {
    const keys = Object.keys(state.errors) as (keyof FormValues)[];
    if (keys.length > 0) {
      setErrors(state.errors);
      setStep(Math.min(...keys.map((k) => FIELD_STEP[k])));
    }
  }, [state]);

  function set<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((prev) => {
      const next = { ...prev, [key]: value } as FormValues;
      if (key === "sport") {
        const allowed = sportInfo(String(value))?.participantTypes ?? [];
        if (!allowed.includes(next.participantType as ParticipantType)) {
          next.participantType = allowed[0] ?? "";
        }
      }
      return next;
    });
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const rest = { ...prev };
      delete rest[key];
      return rest;
    });
  }

  function goNext() {
    const found = validate(values, step as 1 | 2);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }
    setErrors({});
    setStep(step + 1);
  }

  const sport = sportInfo(values.sport);

  return (
    <form action={formAction} noValidate>
      <ol className="mb-8 grid grid-cols-3 gap-2" aria-label="Progress">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const active = n === step;
          const done = n < step;
          return (
            <li
              key={label}
              aria-current={active ? "step" : undefined}
              className={`border-t-2 pt-2 ${
                active ? "border-accent" : done ? "border-ink" : "border-line"
              }`}
            >
              <span className="font-display text-xl font-black tabular-nums">
                {n}
              </span>
              <span
                className={`block text-xs font-semibold uppercase tracking-wider ${
                  active ? "text-ink" : "text-muted"
                }`}
              >
                {label}
              </span>
            </li>
          );
        })}
      </ol>

      <input type="hidden" name="sport" value={values.sport} />
      <input type="hidden" name="format" value={values.format} />
      <input type="hidden" name="participantType" value={values.participantType} />

      {/* STEP 1: BASICS */}
      <section hidden={step !== 1} className="space-y-6">
        <Field label="Tournament name" htmlFor="name" error={errors.name}>
          <input
            id="name"
            name="name"
            type="text"
            maxLength={160}
            value={values.name}
            onChange={(e) => set("name", e.target.value)}
            aria-describedby={errors.name ? "name-error" : undefined}
            placeholder="For example: Inter-School Football Cup"
            className={inputClass}
          />
        </Field>

        <fieldset>
          <legend className="text-sm font-semibold">Sport</legend>
          <div className="mt-1.5 grid gap-3 sm:grid-cols-3">
            {SPORTS.map((s) => (
              <ChoiceCard
                key={s.value}
                group="sport-choice"
                checked={values.sport === s.value}
                onSelect={() => set("sport", s.value)}
                title={s.label}
                blurb={s.blurb}
                dot={s.dot}
              />
            ))}
          </div>
          {errors.sport && (
            <p role="alert" className="mt-1 text-sm text-danger">
              {errors.sport}
            </p>
          )}
        </fieldset>

        <Field
          label="Description (optional)"
          htmlFor="description"
          error={errors.description}
        >
          <textarea
            id="description"
            name="description"
            rows={4}
            maxLength={2000}
            value={values.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder="Who is it for, and what should participants know?"
            className={textareaClass}
          />
        </Field>
      </section>

      {/* STEP 2: RULES AND SCHEDULE */}
      <section hidden={step !== 2} className="space-y-8">
        <fieldset>
          <legend className="text-sm font-semibold">Competition format</legend>
          <div className="mt-1.5 grid gap-3 sm:grid-cols-2">
            {FORMATS.map((f) => (
              <ChoiceCard
                key={f.value}
                group="format-choice"
                checked={values.format === f.value}
                onSelect={() => set("format", f.value)}
                title={f.label}
                blurb={f.blurb}
              />
            ))}
          </div>
          {errors.format && (
            <p role="alert" className="mt-1 text-sm text-danger">
              {errors.format}
            </p>
          )}
        </fieldset>

        <fieldset>
          <legend className="text-sm font-semibold">Who enters</legend>
          <div className="mt-1.5 grid gap-3 sm:grid-cols-2">
            {(sport?.participantTypes ?? []).map((p) => (
              <ChoiceCard
                key={p}
                group="participant-choice"
                checked={values.participantType === p}
                onSelect={() => set("participantType", p)}
                title={PARTICIPANT_LABELS[p].label}
                blurb={PARTICIPANT_LABELS[p].blurb}
              />
            ))}
          </div>
          {errors.participantType && (
            <p role="alert" className="mt-1 text-sm text-danger">
              {errors.participantType}
            </p>
          )}
        </fieldset>

        <div className="grid gap-6 sm:grid-cols-3">
          <Field label="Start date" htmlFor="startDate" error={errors.startDate}>
            <input
              id="startDate"
              name="startDate"
              type="date"
              value={values.startDate}
              onChange={(e) => set("startDate", e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="End date" htmlFor="endDate" error={errors.endDate}>
            <input
              id="endDate"
              name="endDate"
              type="date"
              value={values.endDate}
              onChange={(e) => set("endDate", e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field
            label="Registration closes"
            htmlFor="registrationDeadline"
            error={errors.registrationDeadline}
          >
            <input
              id="registrationDeadline"
              name="registrationDeadline"
              type="date"
              value={values.registrationDeadline}
              onChange={(e) => set("registrationDeadline", e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field
            label="Entry fee in BDT (optional)"
            htmlFor="entryFee"
            error={errors.entryFee}
            hint="Leave empty if not decided. Enter 0 for a free tournament."
          >
            <input
              id="entryFee"
              name="entryFee"
              type="text"
              inputMode="decimal"
              value={values.entryFee}
              onChange={(e) => set("entryFee", e.target.value)}
              placeholder="500"
              className={inputClass}
            />
          </Field>
          <Field
            label="Fee notes (optional)"
            htmlFor="entryFeeNotes"
            error={errors.entryFeeNotes}
            hint="Describe the fee only. Do not enter bank or wallet account numbers."
          >
            <input
              id="entryFeeNotes"
              name="entryFeeNotes"
              type="text"
              maxLength={500}
              value={values.entryFeeNotes}
              onChange={(e) => set("entryFeeNotes", e.target.value)}
              placeholder="For example: per team, paid before the draw"
              className={inputClass}
            />
          </Field>
        </div>

        <Field
          label="Venue information (optional)"
          htmlFor="venueNotes"
          error={errors.venueNotes}
        >
          <textarea
            id="venueNotes"
            name="venueNotes"
            rows={3}
            maxLength={500}
            value={values.venueNotes}
            onChange={(e) => set("venueNotes", e.target.value)}
            placeholder="Grounds, courts or addresses"
            className={textareaClass}
          />
        </Field>
      </section>

      {/* STEP 3: REVIEW */}
      <section hidden={step !== 3}>
        <p className="text-sm text-muted">
          Check the details. The tournament is saved as a draft, and nothing is
          public yet.
        </p>
        <dl className="mt-3 border-t border-ink/20">
          <ReviewRow label="Name" value={values.name.trim()} />
          <ReviewRow label="Sport" value={sport?.label ?? ""} />
          <ReviewRow label="Description" value={values.description.trim()} />
          <ReviewRow
            label="Competition format"
            value={formatInfo(values.format)?.label ?? ""}
          />
          <ReviewRow
            label="Participants"
            value={participantLabel(values.participantType)}
          />
          <ReviewRow
            label="Starts"
            value={values.startDate ? formatDate(values.startDate) : ""}
          />
          <ReviewRow
            label="Ends"
            value={values.endDate ? formatDate(values.endDate) : ""}
          />
          <ReviewRow
            label="Registration closes"
            value={
              values.registrationDeadline
                ? formatDate(values.registrationDeadline)
                : ""
            }
          />
          <ReviewRow
            label="Entry fee"
            value={
              values.entryFee.trim() === ""
                ? ""
                : formatFee(values.entryFee.trim(), "BDT")
            }
          />
          <ReviewRow label="Fee notes" value={values.entryFeeNotes.trim()} />
          <ReviewRow label="Venue" value={values.venueNotes.trim()} />
        </dl>
        {state.message && (
          <p role="alert" className="mt-4 text-sm font-semibold text-danger">
            {state.message}
          </p>
        )}
      </section>

      {/* Banner Studio stays mounted across steps so its hidden inputs survive
          the stepper; it is shown on the final step. */}
      <div className={step === 3 ? "mt-8" : "hidden"}>
        <BannerStudio
          sport={values.sport}
          name={values.name || "New tournament"}
          startDate={values.startDate || null}
          organizerName={organizerName}
          logoUrl={null}
          initialConfig={null}
          currentUrl={null}
          currentThumb={null}
          tournamentId={null}
          userId={userId}
          mode="create"
        />
      </div>

      <div className="mt-8 flex items-center justify-between border-t border-line pt-6">
        {step > 1 ? (
          <Button
            key="back"
            type="button"
            variant="secondary"
            onClick={() => setStep(step - 1)}
          >
            Back
          </Button>
        ) : (
          <span />
        )}
        {step < 3 ? (
          <Button key="next" type="button" onClick={goNext}>
            Continue
          </Button>
        ) : (
          <Button key="create" type="submit" variant="accent" disabled={pending}>
            {pending ? "Creating..." : "Create tournament"}
          </Button>
        )}
      </div>
    </form>
  );
}
