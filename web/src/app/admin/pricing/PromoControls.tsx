"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/Button";
import { inputClass } from "@/components/dashboard/FormField";
import { idleState, type ActionState } from "@/lib/formState";
import { updatePromo } from "../actions";
import { promoWindowLive } from "@/lib/clock";

type Promo = {
  name: string;
  is_active: boolean;
  is_paused: boolean;
  starts_at: string | null;
  ends_at: string | null;
  duration_days: number;
};

const toLocalInput = (iso: string | null): string =>
  iso ? new Date(iso).toISOString().slice(0, 16) : "";

// One global promotion window for every account. Activate, pause, extend or
// end it here — dates are stored as timestamps and enforced on the server.
export function PromoControls({ promo }: { promo: Promo }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updatePromo, idleState);
  const [startsAt, setStartsAt] = useState(toLocalInput(promo.starts_at));
  const [endsAt, setEndsAt] = useState(toLocalInput(promo.ends_at));
  const [isActive, setIsActive] = useState(promo.is_active);
  const [isPaused, setIsPaused] = useState(promo.is_paused);
  const [confirmEnd, setConfirmEnd] = useState(false);

  const live = promoWindowLive(promo);

  function quickExtend(days: number) {
    const base = endsAt ? new Date(endsAt) : new Date();
    base.setDate(base.getDate() + days);
    setEndsAt(base.toISOString().slice(0, 16));
  }

  return (
    <section className="border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{promo.name}</h2>
          <p className="mt-1 text-sm text-ink-2">
            One shared window for every account — never a per-user 30 days. New
            registrations during the window are included automatically. Nothing is
            charged when it ends; accounts return to their own plans.
          </p>
        </div>
        <p
          className={`border px-2 py-1 text-xs font-bold uppercase ${
            live
              ? "border-success text-success"
              : promo.is_active
                ? "border-accent text-ink"
                : "border-line text-ink-2"
          }`}
        >
          {live ? "Live now" : promo.is_paused ? "Paused" : promo.is_active ? "Scheduled / ended" : "Not active"}
        </p>
      </div>

      <form action={action} className="mt-4 space-y-4">
        <input type="hidden" name="isActive" value={isActive ? "1" : "0"} />
        <input type="hidden" name="isPaused" value={isPaused ? "1" : "0"} />
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-xs font-semibold text-muted">
            Starts (server time)
            <input
              type="datetime-local"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              name="startsAt"
              className={inputClass + " mt-1 block"}
            />
          </label>
          <label className="text-xs font-semibold text-muted">
            Ends (start + {promo.duration_days} days)
            <input
              type="datetime-local"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              name="endsAt"
              className={inputClass + " mt-1 block"}
            />
          </label>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={() => quickExtend(7)}>
              + 7 days
            </Button>
            <Button type="button" variant="secondary" onClick={() => quickExtend(30)}>
              + 30 days
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => {
                setIsActive(e.target.checked);
                if (e.target.checked && !startsAt) {
                  setStartsAt(new Date().toISOString().slice(0, 16));
                }
                if (e.target.checked && !endsAt) {
                  const d = new Date();
                  d.setDate(d.getDate() + promo.duration_days);
                  setEndsAt(d.toISOString().slice(0, 16));
                }
              }}
              className="h-4 w-4"
            />
            Promotion active
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={isPaused}
              onChange={(e) => setIsPaused(e.target.checked)}
              className="h-4 w-4"
            />
            Paused (premium on hold)
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="accent" disabled={pending}>
            {pending ? "Saving…" : "Save promotion"}
          </Button>
          {live && !confirmEnd && (
            <Button type="button" variant="secondary" onClick={() => setConfirmEnd(true)}>
              End now…
            </Button>
          )}
          {confirmEnd && (
            <>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  setIsActive(false);
                  setEndsAt(new Date().toISOString().slice(0, 16));
                  setConfirmEnd(false);
                }}
              >
                Set end to now and deactivate
              </Button>
              <Button type="button" variant="secondary" onClick={() => setConfirmEnd(false)}>
                Cancel
              </Button>
            </>
          )}
          {state.message && (
            <p role={state.ok ? "status" : "alert"} className={`text-sm font-semibold ${state.ok ? "text-success" : "text-danger"}`}>
              {state.message}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
