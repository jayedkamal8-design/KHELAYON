"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/Button";
import { inputClass } from "@/components/dashboard/FormField";
import { idleState, type ActionState } from "@/lib/formState";
import { formatKick } from "@/lib/fixtureDisplay";
import { setMatchTime } from "./actions";

// ISO (UTC) -> datetime-local value shown in Asia/Dhaka.
function toInput(iso: string | null): string {
  if (!iso) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}

export function MatchSchedule({
  tournamentId,
  matchId,
  status,
  scheduledAt,
}: {
  tournamentId: string;
  matchId: string;
  status: string;
  scheduledAt: string | null;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    setMatchTime,
    idleState
  );
  const [value, setValue] = useState(() => toInput(scheduledAt));
  const shown = formatKick(scheduledAt);

  if (status !== "scheduled") {
    if (!shown) return null;
    return (
      <p className="text-sm text-ink-2">
        <span className="font-semibold">Kick-off:</span> {shown}
      </p>
    );
  }

  return (
    <form action={action} className="max-w-xl">
      <input type="hidden" name="tournamentId" value={tournamentId} readOnly />
      <input type="hidden" name="matchId" value={matchId} readOnly />
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-semibold">
          Kick-off (Bangladesh time)
          <input
            name="when"
            type="datetime-local"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className={`${inputClass} mt-1.5`}
          />
        </label>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Saving..." : "Save time"}
        </Button>
        <p className="pb-2.5 text-xs text-muted">
          {shown ?? "No time set yet"}
        </p>
      </div>
      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`mt-2 text-sm font-semibold ${state.ok ? "text-success" : "text-danger"}`}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
