"use client";

import { useEffect, useActionState, useRef, useState } from "react";
import { inputClass, Field } from "@/components/dashboard/FormField";
import { Button } from "@/components/Button";
import {
  MAX_TEAM_MEMBERS,
  type TeamMemberInput,
} from "@/lib/registration";
import {
  submitRegistration,
  type RegistrationFormState,
} from "./actions";

const initialRegistrationState: RegistrationFormState = {
  ok: false,
  message: "",
  errors: {},
};

const LOGO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_LOGO_BYTES = 2 * 1024 * 1024;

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

  // --- optional team roster (name + optional shirt number) -----------------
  const [members, setMembers] = useState<TeamMemberInput[]>([]);
  const membersJson = JSON.stringify(
    members.filter((m) => m.name.trim() !== "" || m.shirt.trim() !== "")
  );

  // --- optional team logo (preview / replace / remove) ---------------------
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [logoPreview, setLogoPreview] = useState("");
  const [logoError, setLogoError] = useState("");

  useEffect(() => {
    return () => {
      if (logoPreview) URL.revokeObjectURL(logoPreview);
    };
  }, [logoPreview]);

  function pickLogo(file: File | undefined) {
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) {
      setLogoError("Use a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError("Image must be 2 MB or smaller.");
      return;
    }
    setLogoError("");
    setLogoPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(file);
    });
  }

  function removeLogo() {
    setLogoError("");
    setLogoPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return "";
    });
    if (logoInputRef.current) logoInputRef.current.value = "";
  }

  function setMember(i: number, patch: Partial<TeamMemberInput>) {
    setMembers((rows) =>
      rows.map((row, idx) => (idx === i ? { ...row, ...patch } : row))
    );
  }

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <input type="hidden" name="tournamentId" value={tournamentId} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="participantType" value={participantType} />
      <input type="hidden" name="membersJson" value={membersJson} />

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

          {/* Optional team logo */}
          <div className="border border-line bg-surface p-4">
            <p className="text-sm font-semibold text-ink">
              Team logo{" "}
              <span className="font-normal text-muted">(optional)</span>
            </p>
            <p className="mt-1 text-xs text-muted">
              JPG, PNG or WebP, up to 2 MB. Skip this to keep your team without
              a logo.
            </p>
            <input
              ref={logoInputRef}
              id="teamLogo"
              name="teamLogo"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={pending}
              className="sr-only"
              onChange={(ev) => pickLogo(ev.target.files?.[0])}
            />
            {logoPreview ? (
              <div className="mt-3 flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logoPreview}
                  alt="Team logo preview"
                  className="h-16 w-16 border border-line object-cover"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => logoInputRef.current?.click()}
                    className="border border-ink/20 px-3 py-1.5 text-xs font-semibold uppercase tracking-widest hover:bg-canvas"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={removeLogo}
                    className="border border-danger/40 px-3 py-1.5 text-xs font-semibold uppercase tracking-widest text-danger hover:bg-danger/5"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={pending}
                onClick={() => logoInputRef.current?.click()}
                className="mt-3 border border-ink/20 px-3 py-1.5 text-xs font-semibold uppercase tracking-widest hover:bg-canvas"
              >
                Choose image
              </button>
            )}
            {(logoError || e.teamLogo) && (
              <p role="alert" className="mt-2 text-xs text-danger">
                {logoError || e.teamLogo}
              </p>
            )}
          </div>

          {/* Optional team members */}
          <div className="border border-line bg-surface p-4">
            <p className="text-sm font-semibold text-ink">
              Team members{" "}
              <span className="font-normal text-muted">(optional)</span>
            </p>
            <p className="mt-1 text-xs text-muted">
              Add players now or let the organizer add them later. Shirt
              numbers are optional (0-999).
            </p>
            {members.length > 0 && (
              <ul className="mt-3 space-y-2">
                {members.map((m, i) => (
                  <li key={i} className="flex flex-wrap items-start gap-2">
                    <input
                      type="text"
                      value={m.name}
                      maxLength={120}
                      disabled={pending}
                      aria-label={`Player ${i + 1} name`}
                      placeholder="Player name"
                      onChange={(ev) => setMember(i, { name: ev.target.value })}
                      className={`${inputClass} min-w-40 flex-1`}
                    />
                    <input
                      type="text"
                      value={m.shirt}
                      maxLength={3}
                      inputMode="numeric"
                      disabled={pending}
                      aria-label={`Player ${i + 1} shirt number`}
                      placeholder="No."
                      onChange={(ev) =>
                        setMember(i, { shirt: ev.target.value.replace(/\D/g, "") })
                      }
                      className={`${inputClass} w-20`}
                    />
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        setMembers((rows) => rows.filter((_, idx) => idx !== i))
                      }
                      className="border border-danger/40 px-2.5 py-1.5 text-xs font-semibold uppercase tracking-widest text-danger hover:bg-danger/5"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {e.members && (
              <p role="alert" className="mt-2 text-xs text-danger">
                {e.members}
              </p>
            )}
            {members.length < MAX_TEAM_MEMBERS && (
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  setMembers((rows) => [...rows, { name: "", shirt: "" }])
                }
                className="mt-3 border border-ink/20 px-3 py-1.5 text-xs font-semibold uppercase tracking-widest hover:bg-canvas"
              >
                Add player
              </button>
            )}
          </div>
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
