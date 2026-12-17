"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/Button";
import { inputClass, textareaClass } from "@/components/dashboard/FormField";
import { idleState, type ActionState } from "@/lib/formState";
import { updatePlan } from "../actions";

type Plan = {
  code: string;
  name: string;
  tagline: string;
  price_monthly: number;
  price_yearly: number;
  currency: string;
  audience: string;
  limits: Record<string, unknown>;
  features: Record<string, unknown>;
  is_active: boolean;
};

// Edit one plan's prices, limits and feature flags. Changes are validated
// and logged with before/after in the admin activity log.
export function PlanEditor({ plan }: { plan: Plan }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updatePlan, idleState);
  const [priceMonthly, setPriceMonthly] = useState(String(plan.price_monthly));
  const [priceYearly, setPriceYearly] = useState(String(plan.price_yearly));
  const [limits, setLimits] = useState(JSON.stringify(plan.limits, null, 2));
  const [features, setFeatures] = useState(JSON.stringify(plan.features, null, 2));
  const [isActive, setIsActive] = useState(plan.is_active);
  const [open, setOpen] = useState(false);

  return (
    <div className="border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">
            {plan.name}{" "}
            <span className="text-xs font-normal text-muted">({plan.code.replace(/_/g, " ")})</span>
            {!isActive && (
              <span className="ml-2 border border-danger px-1.5 py-0.5 text-[10px] font-bold uppercase text-danger">
                Disabled
              </span>
            )}
          </p>
          <p className="text-sm text-ink-2">{plan.tagline}</p>
        </div>
        <div className="text-right">
          <p className="font-display text-2xl font-black">
            {plan.currency === "BDT" ? "৳" : ""}
            {Number(plan.price_monthly).toLocaleString("en-US")}
            <span className="text-sm font-semibold text-muted"> / month</span>
          </p>
          <p className="text-xs text-muted">
            {plan.currency === "BDT" ? "৳" : ""}
            {Number(plan.price_yearly).toLocaleString("en-US")} / year
          </p>
        </div>
      </div>

      <Button type="button" variant="secondary" className="mt-4" onClick={() => setOpen(!open)}>
        {open ? "Close editor" : "Edit plan…"}
      </Button>

      {open && (
        <form action={action} className="mt-4 space-y-4 border-t border-line pt-4">
          <input type="hidden" name="code" value={plan.code} />
          <input type="hidden" name="isActive" value={isActive ? "1" : "0"} />
          <div className="flex flex-wrap gap-4">
            <label className="text-xs font-semibold text-muted">
              Monthly price ({plan.currency})
              <input
                value={priceMonthly}
                onChange={(e) => setPriceMonthly(e.target.value)}
                inputMode="decimal"
                className={inputClass + " mt-1 block w-36"}
                name="priceMonthly"
              />
            </label>
            <label className="text-xs font-semibold text-muted">
              Yearly price ({plan.currency})
              <input
                value={priceYearly}
                onChange={(e) => setPriceYearly(e.target.value)}
                inputMode="decimal"
                className={inputClass + " mt-1 block w-36"}
                name="priceYearly"
              />
            </label>
            <label className="flex items-end gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4"
              />
              Plan available for new subscriptions
            </label>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <label className="text-xs font-semibold text-muted">
              Limits (JSON — e.g. max_active_tournaments, storage_mb)
              <textarea
                name="limits"
                value={limits}
                onChange={(e) => setLimits(e.target.value)}
                rows={6}
                className={textareaClass + " mt-1 font-mono text-xs"}
              />
            </label>
            <label className="text-xs font-semibold text-muted">
              Feature flags (JSON — true/false per feature)
              <textarea
                name="features"
                value={features}
                onChange={(e) => setFeatures(e.target.value)}
                rows={6}
                className={textareaClass + " mt-1 font-mono text-xs"}
              />
            </label>
          </div>
          <div className="flex items-center gap-3">
            <Button type="submit" variant="accent" disabled={pending}>
              {pending ? "Saving…" : "Save plan"}
            </Button>
            {state.message && (
              <p role={state.ok ? "status" : "alert"} className={`text-sm font-semibold ${state.ok ? "text-success" : "text-danger"}`}>
                {state.message}
              </p>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
