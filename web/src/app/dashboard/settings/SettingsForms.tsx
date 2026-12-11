"use client";

import { useActionState } from "react";
import { Button } from "@/components/Button";
import { Field, inputClass } from "@/components/dashboard/FormField";
import { idleState, type ActionState } from "@/lib/formState";
import { renameWorkspace, updateProfileName } from "./actions";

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

export function ProfileForm({ initialName }: { initialName: string }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    updateProfileName,
    idleState
  );
  return (
    <form action={formAction} className="max-w-md">
      <Field label="Your name" htmlFor="displayName">
        <input
          id="displayName"
          name="displayName"
          type="text"
          maxLength={80}
          defaultValue={initialName}
          className={inputClass}
        />
      </Field>
      <div className="mt-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : "Save name"}
        </Button>
      </div>
      <Message state={state} />
    </form>
  );
}

export function WorkspaceForm({
  id,
  initialName,
  kind,
}: {
  id: string;
  initialName: string;
  kind: string;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    renameWorkspace,
    idleState
  );
  return (
    <form action={formAction} className="max-w-md">
      <input type="hidden" name="id" value={id} />
      <Field label={`Workspace name (${kind})`} htmlFor={`ws-${id}`}>
        <input
          id={`ws-${id}`}
          name="name"
          type="text"
          maxLength={120}
          defaultValue={initialName}
          className={inputClass}
        />
      </Field>
      <div className="mt-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : "Rename workspace"}
        </Button>
      </div>
      <Message state={state} />
    </form>
  );
}
