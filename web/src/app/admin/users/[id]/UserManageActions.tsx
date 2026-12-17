"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/Button";
import { inputClass, selectClass } from "@/components/dashboard/FormField";
import { idleState, type ActionState } from "@/lib/formState";
import { grantSubscription, revokeSubscription, suspendUser } from "../../actions";

export function UserManageActions({
  userId,
  isSuspended,
  plans,
}: {
  userId: string;
  isSuspended: boolean;
  plans: { code: string; name: string }[];
}) {
  const [susState, susAction, susPending] = useActionState<ActionState, FormData>(suspendUser, idleState);
  const [grantState, grantAction, grantPending] = useActionState<ActionState, FormData>(grantSubscription, idleState);
  const [revokeState, revokeAction, revokePending] = useActionState<ActionState, FormData>(revokeSubscription, idleState);
  const [confirmSuspend, setConfirmSuspend] = useState(false);

  const msg = (s: ActionState) =>
    s.message ? (
      <p role={s.ok ? "status" : "alert"} className={`mt-2 text-sm font-semibold ${s.ok ? "text-success" : "text-danger"}`}>
        {s.message}
      </p>
    ) : null;

  return (
    <div className="space-y-6">
      <section className="border border-line bg-surface p-5">
        <h2 className="font-semibold">Subscription access</h2>
        <p className="mt-1 text-sm text-ink-2">
          Grants are recorded with your admin ID, the reason and the previous state.
          Nothing is charged — payment gateways stay out of the loop.
        </p>
        <form action={grantAction} className="mt-3 space-y-3">
          <input type="hidden" name="userId" value={userId} />
          <div className="flex flex-wrap gap-3">
            <label className="text-xs font-semibold text-muted">
              Plan
              <select name="plan" className={selectClass + " mt-1 block"} defaultValue="organizer_pro">
                {plans.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-muted">
              Duration (days, blank = no expiry)
              <input name="days" inputMode="numeric" placeholder="30" className={inputClass + " mt-1 block w-40"} />
            </label>
            <label className="flex-1 text-xs font-semibold text-muted">
              Reason (kept in the audit log)
              <input name="reason" maxLength={200} className={inputClass + " mt-1 block w-full"} />
            </label>
          </div>
          <Button type="submit" variant="accent" disabled={grantPending}>
            {grantPending ? "Granting…" : "Grant / change plan"}
          </Button>
          {msg(grantState)}
        </form>

        <form action={revokeAction} className="mt-4 border-t border-line pt-4">
          <input type="hidden" name="userId" value={userId} />
          <label className="block text-xs font-semibold text-muted">
            Reason for revoking (kept in the audit log)
            <input name="reason" maxLength={200} className={inputClass + " mt-1 block w-full max-w-md"} />
          </label>
          <Button type="submit" variant="secondary" disabled={revokePending} className="mt-3">
            {revokePending ? "Revoking…" : "Revoke paid access (back to Free)"}
          </Button>
          {msg(revokeState)}
        </form>
      </section>

      <section className="border border-line bg-surface p-5">
        <h2 className="font-semibold">{isSuspended ? "Restore account" : "Suspend account"}</h2>
        <p className="mt-1 text-sm text-ink-2">
          {isSuspended
            ? "Restoring returns the account to normal use immediately."
            : "A suspended account cannot create tournaments or run matches. Its data is untouched."}
        </p>
        <form action={susAction} className="mt-3 space-y-3">
          <input type="hidden" name="userId" value={userId} />
          <input type="hidden" name="suspend" value={isSuspended ? "0" : "1"} />
          {!isSuspended && (
            <label className="block text-xs font-semibold text-muted">
              Reason (kept in the audit log)
              <input name="reason" maxLength={200} required className={inputClass + " mt-1 block w-full max-w-md"} />
            </label>
          )}
          {!isSuspended && !confirmSuspend ? (
            <Button type="button" variant="secondary" onClick={() => setConfirmSuspend(true)}>
              Suspend this account…
            </Button>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant={isSuspended ? "accent" : "primary"} disabled={susPending}>
                {susPending ? "Saving…" : isSuspended ? "Restore account" : "Yes, suspend the account"}
              </Button>
              {!isSuspended && (
                <Button type="button" variant="secondary" onClick={() => setConfirmSuspend(false)}>
                  Cancel
                </Button>
              )}
            </div>
          )}
          {msg(susState)}
        </form>
      </section>
    </div>
  );
}
