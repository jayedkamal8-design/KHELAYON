"use client";

import { useActionState } from "react";
import { acceptInvite, idleInviteState } from "./actions";
import { Button } from "@/components/Button";

export function InviteForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(acceptInvite, idleInviteState);
  return (
    <form action={action}>
      <input type="hidden" name="token" value={token} />
      <Button type="submit" disabled={pending}>
        {pending ? "Accepting..." : "Accept and start scoring"}
      </Button>
      {state.message && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {state.message}
        </p>
      )}
    </form>
  );
}
