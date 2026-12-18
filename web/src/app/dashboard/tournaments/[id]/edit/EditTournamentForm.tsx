"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/Button";
import { Field, inputClass, textareaClass } from "@/components/dashboard/FormField";
import { BannerStudio } from "@/components/dashboard/BannerStudio";
import { updateTournament } from "../actions";
import {
  formatInfo,
  participantLabel,
  sportInfo,
  type Tournament,
} from "@/lib/tournamentMeta";
import {
  validate,
  type CreateState,
  type FieldErrors,
  type FormValues,
} from "@/lib/tournamentValidation";

const initialState: CreateState = { errors: {}, message: "" };

export function EditTournamentForm({
  t,
  userId,
  organizerName,
}: {
  t: Tournament;
  userId: string;
  organizerName: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    updateTournament,
    initialState
  );
  const [values, setValues] = useState({
    name: t.name,
    description: t.description ?? "",
    startDate: t.start_date ?? "",
    endDate: t.end_date ?? "",
    registrationDeadline: t.registration_deadline ?? "",
    registrationOpensAt: t.registration_opens_at
      ? t.registration_opens_at.slice(0, 10)
      : "",
    maxEntries: t.max_entries === null ? "" : String(t.max_entries),
    entryFee: t.entry_fee === null ? "" : String(Number(t.entry_fee)),
    entryFeeNotes: t.entry_fee_notes ?? "",
    venueNotes: t.venue_notes ?? "",
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [settings, setSettings] = useState({
    matchMinutes: String(t.match_minutes ?? 90),
    extraTimeMinutes: String(t.extra_time_minutes ?? 0),
    playersPerSide: String(t.players_per_side ?? 11),
  });
  const [settingsErrors, setSettingsErrors] = useState<{
    matchMinutes?: string;
    extraTimeMinutes?: string;
    playersPerSide?: string;
    groupCount?: string;
    qualifyPerGroup?: string;
  }>({});
  const [groupSettings, setGroupSettings] = useState({
    groupCount: String(t.group_count ?? 4),
    qualifyPerGroup: String(t.qualify_per_group ?? 2),
  });

  useEffect(() => {
    if (Object.keys(state.errors).length > 0) setErrors(state.errors);
  }, [state]);

  function setSetting(key: keyof typeof settings, value: string) {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setSettingsErrors((prev) => {
      if (!prev[key]) return prev;
      const rest = { ...prev };
      delete rest[key];
      return rest;
    });
  }

  function settingsValid(): boolean {
    const found: typeof settingsErrors = {};
    if (t.sport === "football") {
      const m = Number(settings.matchMinutes);
      const x = Number(settings.extraTimeMinutes);
      const p = Number(settings.playersPerSide);
      if (!Number.isInteger(m) || m < 2 || m > 240 || m % 2 !== 0) {
        found.matchMinutes = "Even number of minutes, 2 to 240.";
      }
      if (!Number.isInteger(x) || x < 0 || x > 120 || x % 2 !== 0) {
        found.extraTimeMinutes = "0 (none) or an even number of minutes, 2 to 120.";
      }
      if (!Number.isInteger(p) || p < 3) {
        found.playersPerSide = "At least 3.";
      }
    }
    if (t.format === "groups") {
      const gc = Number(groupSettings.groupCount);
      const q = Number(groupSettings.qualifyPerGroup);
      if (!Number.isInteger(gc) || gc < 2 || gc > 8) {
        found.groupCount = "2 to 8 groups.";
      }
      if (q !== 1 && q !== 2) {
        found.qualifyPerGroup = "Top 1 or top 2 of each group.";
      }
    }
    setSettingsErrors(found);
    return Object.keys(found).length === 0;
  }

  function set(key: keyof typeof values, value: string) {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const rest = { ...prev };
      delete rest[key];
      return rest;
    });
  }

  function checkBeforeSubmit(e: { preventDefault: () => void }) {
    const full: FormValues = {
      ...values,
      sport: t.sport,
      format: t.format,
      participantType: t.participant_type,
    };
    const found = validate(full, "all");
    const settingsOk =
      t.sport === "football" || t.format === "groups" ? settingsValid() : true;
    if (Object.keys(found).length > 0 || !settingsOk) {
      e.preventDefault();
      setErrors(found);
    }
  }

  return (
    <form action={formAction} onSubmit={checkBeforeSubmit} noValidate className="space-y-8">
      <input type="hidden" name="id" value={t.id} />

      <div className="border border-line bg-surface p-4 text-sm">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-muted">
          Fixed after creation
        </p>
        <p className="mt-1">
          {sportInfo(t.sport)?.label ?? t.sport} ·{" "}
          {formatInfo(t.format)?.label ?? t.format} ·{" "}
          {participantLabel(t.participant_type)}
        </p>
      </div>

      <Field label="Tournament name" htmlFor="name" error={errors.name}>
        <input
          id="name"
          name="name"
          type="text"
          maxLength={160}
          value={values.name}
          onChange={(e) => set("name", e.target.value)}
          className={inputClass}
        />
      </Field>

      <Field label="Description (optional)" htmlFor="description" error={errors.description}>
        <textarea
          id="description"
          name="description"
          rows={4}
          maxLength={2000}
          value={values.description}
          onChange={(e) => set("description", e.target.value)}
          className={textareaClass}
        />
      </Field>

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
          label="Registration opens (optional)"
          htmlFor="registrationOpensAt"
          error={errors.registrationOpensAt}
          hint="Leave empty to open registration immediately."
        >
          <input
            id="registrationOpensAt"
            name="registrationOpensAt"
            type="date"
            value={values.registrationOpensAt}
            onChange={(e) => set("registrationOpensAt", e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field
          label="Capacity (optional)"
          htmlFor="maxEntries"
          error={errors.maxEntries}
          hint="How many entries fit. Leave empty for unlimited. When full, new registrations join a waitlist."
        >
          <input
            id="maxEntries"
            name="maxEntries"
            type="number"
            min={1}
            max={999999}
            inputMode="numeric"
            value={values.maxEntries}
            onChange={(e) => set("maxEntries", e.target.value)}
            className={inputClass}
            placeholder="Unlimited"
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
            className={inputClass}
          />
        </Field>
      </div>

      <Field label="Venue information (optional)" htmlFor="venueNotes" error={errors.venueNotes}>
        <textarea
          id="venueNotes"
          name="venueNotes"
          rows={3}
          maxLength={500}
          value={values.venueNotes}
          onChange={(e) => set("venueNotes", e.target.value)}
          className={textareaClass}
        />
      </Field>

      {t.sport === "football" && (
        <section className="border border-line bg-surface p-4" aria-label="Match settings">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-muted">
            Match settings (football)
          </p>
          <div className="mt-3 grid gap-6 sm:grid-cols-3">
            <Field
              label="Match length (minutes)"
              htmlFor="matchMinutes"
              error={settingsErrors.matchMinutes}
              hint="Two equal halves. Default 90. Locked once a match starts."
            >
              <input
                id="matchMinutes"
                name="matchMinutes"
                type="text"
                inputMode="numeric"
                value={settings.matchMinutes}
                onChange={(e) => setSetting("matchMinutes", e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field
              label="Extra time (minutes)"
              htmlFor="extraTimeMinutes"
              error={settingsErrors.extraTimeMinutes}
              hint="0 means none; knockout ties then go straight to penalties."
            >
              <input
                id="extraTimeMinutes"
                name="extraTimeMinutes"
                type="text"
                inputMode="numeric"
                value={settings.extraTimeMinutes}
                onChange={(e) => setSetting("extraTimeMinutes", e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field
              label="Players per side"
              htmlFor="playersPerSide"
              error={settingsErrors.playersPerSide}
              hint="Maximum starting players. Minimum 3, default 11."
            >
              <input
                id="playersPerSide"
                name="playersPerSide"
                type="text"
                inputMode="numeric"
                value={settings.playersPerSide}
                onChange={(e) => setSetting("playersPerSide", e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
        </section>
      )}

      {t.format === "groups" && (
        <section className="border border-line bg-surface p-4" aria-label="Group settings">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-muted">
            Group settings
          </p>
          <div className="mt-3 grid gap-6 sm:grid-cols-2">
            <Field
              label="Number of groups"
              htmlFor="groupCount"
              error={settingsErrors.groupCount}
              hint="2 to 8. Entries are dealt into balanced groups by the draw. Needs at least 2 entries per group."
            >
              <input
                id="groupCount"
                name="groupCount"
                type="text"
                inputMode="numeric"
                value={groupSettings.groupCount}
                onChange={(e) => {
                  setGroupSettings((prev) => ({ ...prev, groupCount: e.target.value }));
                  setSettingsErrors((prev) => {
                    if (!prev.groupCount) return prev;
                    const rest = { ...prev };
                    delete rest.groupCount;
                    return rest;
                  });
                }}
                className={inputClass}
              />
            </Field>
            <Field
              label="Teams qualifying per group"
              htmlFor="qualifyPerGroup"
              error={settingsErrors.qualifyPerGroup}
              hint="1 = only the group winner, 2 = winner and runner-up go to the knockout."
            >
              <input
                id="qualifyPerGroup"
                name="qualifyPerGroup"
                type="text"
                inputMode="numeric"
                value={groupSettings.qualifyPerGroup}
                onChange={(e) => {
                  setGroupSettings((prev) => ({
                    ...prev,
                    qualifyPerGroup: e.target.value,
                  }));
                  setSettingsErrors((prev) => {
                    if (!prev.qualifyPerGroup) return prev;
                    const rest = { ...prev };
                    delete rest.qualifyPerGroup;
                    return rest;
                  });
                }}
                className={inputClass}
              />
            </Field>
          </div>
        </section>
      )}

      <div className="mt-8">
        <BannerStudio
          sport={t.sport}
          name={values.name || t.name}
          startDate={values.startDate || t.start_date || null}
          organizerName={organizerName}
          logoUrl={t.logo_url}
          initialConfig={t.banner_config}
          currentUrl={t.banner_url}
          currentThumb={t.banner_thumb_url}
          tournamentId={t.id}
          userId={userId}
          mode="edit"
        />
      </div>

      {state.message && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {state.message}
        </p>
      )}

      <div className="flex items-center justify-between border-t border-line pt-6">
        <Link href={`/dashboard/tournaments/${t.id}`} className="text-sm font-semibold underline">
          Cancel
        </Link>
        <Button type="submit" variant="accent" disabled={pending}>
          {pending ? "Saving..." : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
