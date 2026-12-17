"use client";

import { useActionState } from "react";
import { bootstrapAdmin } from "./actions";
import { Button } from "@/components/Button";
import { Field, inputClass } from "@/components/dashboard/FormField";
import { idleState } from "@/lib/formState";
import type { ActionState } from "@/lib/formState";

export function BootstrapForm({ email }: { email: string }) {
  const [state, formAction] = useActionState<ActionState, FormData>(bootstrapAdmin, idleState);

  return (
    <form action={formAction} className="space-y-4 border border-line bg-surface p-6">
      <p className="text-sm text-muted">
        You are promoting <strong>{email}</strong> to <strong>Super Admin</strong>. This grants full
        access to every user, tournament and organization on the platform. The setup secret is the
        <code> ADMIN_BOOTSTRAP_SECRET</code> value configured in the deployment environment — it is
        verified on the server and never stored or echoed back.
      </p>

      <Field label="Setup secret" htmlFor="secret">
        <input
          id="secret"
          name="secret"
          type="password"
          required
          autoComplete="off"
          className={inputClass}
          placeholder="Paste the deployment secret"
        />
      </Field>

      <Field label="Type GRANT to confirm" htmlFor="confirm">
        <input
          id="confirm"
          name="confirm"
          required
          autoComplete="off"
          className={inputClass}
          placeholder="GRANT"
        />
      </Field>

      {state?.message && (
        <p
          className={`text-sm ${state.ok ? "text-green-700" : "text-red-700"}`}
          role="status"
        >
          {state.message}
        </p>
      )}

      <Button type="submit" size="lg" className="w-full">
        Make this account Super Admin
      </Button>
    </form>
  );
}
