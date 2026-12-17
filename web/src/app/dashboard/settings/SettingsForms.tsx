"use client";

import { useActionState } from "react";
import { Button } from "@/components/Button";
import { Field, inputClass, selectClass } from "@/components/dashboard/FormField";
import { idleState, type ActionState } from "@/lib/formState";
import { renameWorkspace, updateOrganizerProfile } from "./actions";

function Message({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={`mt-2 text-sm font-semibold ${
        state.ok ? "text-success" : "text-danger"
      }`}
    >
      {state.message}
    </p>
  );
}

const fileClass =
  "block w-full text-sm text-muted file:mr-3 file:cursor-pointer file:border file:border-line file:bg-canvas file:px-3 file:py-2 file:text-xs file:font-semibold file:uppercase file:tracking-widest file:text-ink hover:file:bg-surface";

export type OrganizerProfileInitial = {
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  location: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactVisibility: string;
  facebookUrl: string | null;
  instagramUrl: string | null;
  youtubeUrl: string | null;
  websiteUrl: string | null;
};

export function ProfileForm({ initial }: { initial: OrganizerProfileInitial }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    updateOrganizerProfile,
    idleState
  );
  return (
    <form action={formAction} className="max-w-2xl space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Display name" htmlFor="displayName">
          <input
            id="displayName"
            name="displayName"
            type="text"
            maxLength={80}
            defaultValue={initial.displayName}
            className={inputClass}
            required
          />
        </Field>
        <Field label="Location" htmlFor="location">
          <input
            id="location"
            name="location"
            type="text"
            maxLength={120}
            defaultValue={initial.location ?? ""}
            placeholder="Dhaka, Bangladesh"
            className={inputClass}
          />
        </Field>
      </div>

      <Field label="Organizer bio" htmlFor="bio">
        <textarea
          id="bio"
          name="bio"
          rows={3}
          maxLength={500}
          defaultValue={initial.bio ?? ""}
          placeholder="Who you are, what you run, what players can expect."
          className={inputClass}
        />
        <span className="mt-1 block text-xs text-muted">
          Up to 500 characters. Shown on your public organizer page.
        </span>
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Profile picture" htmlFor="avatar">
          <input
            id="avatar"
            name="avatar"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className={fileClass}
          />
          <span className="mt-1 block text-xs text-muted">
            JPG, PNG or WebP, up to 2 MB.
            {initial.avatarUrl ? " A new file replaces the current picture." : ""}
          </span>
        </Field>
        <div className="flex items-end gap-3 pb-1">
          {initial.avatarUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={initial.avatarUrl}
              alt=""
              className="h-14 w-14 rounded-full border border-line object-cover"
            />
          )}
          <p className="text-xs text-muted">
            Your picture appears on the public organizer page.
          </p>
        </div>
      </div>

      <fieldset className="border border-line p-4">
        <legend className="px-1 text-xs font-semibold uppercase tracking-widest text-muted">
          Contact details
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Contact email" htmlFor="contactEmail">
            <input
              id="contactEmail"
              name="contactEmail"
              type="email"
              maxLength={254}
              defaultValue={initial.contactEmail ?? ""}
              placeholder="you@example.com"
              className={inputClass}
            />
          </Field>
          <Field label="Contact phone" htmlFor="contactPhone">
            <input
              id="contactPhone"
              name="contactPhone"
              type="tel"
              maxLength={30}
              defaultValue={initial.contactPhone ?? ""}
              placeholder="+880 1XXXXXXXXX"
              className={inputClass}
            />
          </Field>
        </div>
        <Field label="Who can see these details" htmlFor="contactVisibility">
          <select
            id="contactVisibility"
            name="contactVisibility"
            defaultValue={initial.contactVisibility === "public" ? "public" : "private"}
            className={selectClass}
          >
            <option value="private">Only me — never shown publicly</option>
            <option value="public">Public — shown on my organizer page</option>
          </select>
        </Field>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Facebook" htmlFor="facebook">
          <input
            id="facebook"
            name="facebook"
            type="url"
            maxLength={300}
            defaultValue={initial.facebookUrl ?? ""}
            placeholder="https://facebook.com/…"
            className={inputClass}
          />
        </Field>
        <Field label="Instagram" htmlFor="instagram">
          <input
            id="instagram"
            name="instagram"
            type="url"
            maxLength={300}
            defaultValue={initial.instagramUrl ?? ""}
            placeholder="https://instagram.com/…"
            className={inputClass}
          />
        </Field>
        <Field label="YouTube" htmlFor="youtube">
          <input
            id="youtube"
            name="youtube"
            type="url"
            maxLength={300}
            defaultValue={initial.youtubeUrl ?? ""}
            placeholder="https://youtube.com/…"
            className={inputClass}
          />
        </Field>
        <Field label="Website" htmlFor="website">
          <input
            id="website"
            name="website"
            type="url"
            maxLength={300}
            defaultValue={initial.websiteUrl ?? ""}
            placeholder="https://…"
            className={inputClass}
          />
        </Field>
      </div>

      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : "Save profile"}
        </Button>
        <Message state={state} />
      </div>
    </form>
  );
}

export function WorkspaceForm({
  id,
  initialName,
  kind,
  initialLocation,
  initialDescription,
  initialLogo,
}: {
  id: string;
  initialName: string;
  kind: string;
  initialLocation: string | null;
  initialDescription: string | null;
  initialLogo: string | null;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    renameWorkspace,
    idleState
  );
  return (
    <form action={formAction} className="max-w-2xl space-y-4 border border-line p-4">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`Workspace name (${kind})`} htmlFor={`ws-${id}`}>
          <input
            id={`ws-${id}`}
            name="name"
            type="text"
            maxLength={120}
            defaultValue={initialName}
            className={inputClass}
            required
          />
        </Field>
        <Field label="Location" htmlFor={`wsloc-${id}`}>
          <input
            id={`wsloc-${id}`}
            name="location"
            type="text"
            maxLength={120}
            defaultValue={initialLocation ?? ""}
            placeholder="City, district"
            className={inputClass}
          />
        </Field>
      </div>
      <Field label="About this organizer" htmlFor={`wsdesc-${id}`}>
        <textarea
          id={`wsdesc-${id}`}
          name="description"
          rows={2}
          maxLength={400}
          defaultValue={initialDescription ?? ""}
          placeholder="Short description shown on your public organizer page."
          className={inputClass}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Organization logo" htmlFor={`wslogo-${id}`}>
          <input
            id={`wslogo-${id}`}
            name="logo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className={fileClass}
          />
          <span className="mt-1 block text-xs text-muted">
            JPG, PNG or WebP, up to 2 MB.
            {initialLogo ? " A new file replaces the current logo." : ""}
          </span>
        </Field>
        {initialLogo && (
          <div className="flex items-end gap-3 pb-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={initialLogo}
              alt=""
              className="h-14 w-14 border border-line object-cover"
            />
          </div>
        )}
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : "Save workspace"}
        </Button>
        <Message state={state} />
      </div>
    </form>
  );
}
