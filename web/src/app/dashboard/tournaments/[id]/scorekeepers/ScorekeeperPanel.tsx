"use client";

import { useActionState, useState } from "react";
import {
  createInvitation,
  resendInvitation,
  revokeInvitation,
  idleInviteActionState,
  type InviteActionState,
} from "./actions";
import { inputClass } from "@/components/dashboard/FormField";
import { Button } from "@/components/Button";
import {
  invitationStatus,
  INVITE_STATUS_LABELS,
  type InviteStatus,
} from "@/lib/scorekeeperInvite";

type MatchOption = { id: string; label: string; when: string | null };
type InviteRow = {
  id: string;
  email: string | null;
  scope: string;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  created_at: string;
  email_sent_at: string | null;
  matchIds: string[];
};

const CHIP: Record<InviteStatus, string> = {
  pending: "border-brass/50 text-brass",
  accepted: "border-turf/50 text-turf",
  expired: "border-line text-muted",
  revoked: "border-danger/40 text-danger",
};

function RowActions({ row, tournamentId }: { row: InviteRow; tournamentId: string }) {
  const [revokeState, revokeAction, revokePending] = useActionState<InviteActionState, FormData>(
    revokeInvitation,
    idleInviteActionState
  );
  const [resendState, resendAction, resendPending] = useActionState<InviteActionState, FormData>(
    resendInvitation,
    idleInviteActionState
  );
  const status = invitationStatus(row);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === "pending" && (
        <>
          <form action={resendAction}>
            <input type="hidden" name="tournamentId" value={tournamentId} />
            <input type="hidden" name="invitationId" value={row.id} />
            <Button type="submit" variant="secondary" disabled={resendPending}>
              {resendPending ? "Working..." : "Resend"}
            </Button>
          </form>
          <form action={revokeAction}>
            <input type="hidden" name="tournamentId" value={tournamentId} />
            <input type="hidden" name="invitationId" value={row.id} />
            <Button type="submit" variant="ghost" disabled={revokePending}>
              {revokePending ? "Working..." : "Revoke"}
            </Button>
          </form>
        </>
      )}
      {status === "accepted" && (
        <form action={revokeAction}>
          <input type="hidden" name="tournamentId" value={tournamentId} />
          <input type="hidden" name="invitationId" value={row.id} />
          <Button type="submit" variant="ghost" disabled={revokePending}>
            {revokePending ? "Working..." : "Remove access"}
          </Button>
        </form>
      )}
      {(revokeState.message || resendState.message) && (
        <p className="w-full text-xs text-ink-2">
          {revokeState.message || resendState.message}
          {resendState.link && (
            <span className="block break-all font-mono text-[11px]">{resendState.link}</span>
          )}
        </p>
      )}
    </div>
  );
}

export function ScorekeeperPanel({
  tournamentId,
  matches,
  invitations,
}: {
  tournamentId: string;
  matches: MatchOption[];
  invitations: InviteRow[];
}) {
  const [state, action, pending] = useActionState<InviteActionState, FormData>(
    createInvitation,
    idleInviteActionState
  );
  const [scope, setScope] = useState("tournament");
  const [copied, setCopied] = useState(false);

  return (
    <div className="space-y-8">
      <section className="border border-line bg-surface p-5">
        <h2 className="font-semibold">Invite a scorekeeper</h2>
        <p className="mt-1 max-w-2xl text-sm text-ink-2">
          Enter an email to have the invitation sent through the configured Brevo
          email service — or leave it empty and copy the link to share it yourself.
          The link works <strong>once</strong>, expires in 7 days, and can be
          revoked at any time. The status list shows truthfully whether an email
          was confirmed delivered.
        </p>
        <form action={action} className="mt-4 space-y-4">
          <input type="hidden" name="tournamentId" value={tournamentId} />
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="font-medium">Their email (optional, for your records)</span>
              <input
                type="email"
                name="email"
                maxLength={200}
                placeholder="scorekeeper@example.com"
                className={`mt-1 ${inputClass}`}
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium">Access scope</span>
              <select
                name="scope"
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                className={`mt-1 ${inputClass} kh-select`}
              >
                <option value="tournament">Every match in this tournament</option>
                <option value="matches">Specific matches only</option>
              </select>
            </label>
          </div>
          {scope === "matches" && (
            <fieldset>
              <legend className="text-xs font-semibold uppercase tracking-widest text-muted">
                Assigned matches
              </legend>
              <div className="mt-2 grid max-h-64 gap-2 overflow-y-auto border border-line p-3 sm:grid-cols-2">
                {matches.length === 0 && (
                  <p className="text-sm text-muted">No fixtures yet — generate fixtures first.</p>
                )}
                {matches.map((m) => (
                  <label key={m.id} className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name="matchIds" value={m.id} className="mt-0.5" />
                    <span>
                      {m.label}
                      {m.when ? <span className="block text-xs text-muted">{m.when}</span> : null}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <Button type="submit" disabled={pending}>
            {pending ? "Creating..." : "Create invitation link"}
          </Button>
          {state.message && (
            <div
              role={state.ok ? "status" : "alert"}
              className={`border p-3 text-sm ${state.ok ? "border-turf/40 text-ink" : "border-danger/40 text-danger"}`}
            >
              {state.message}
              {state.link && (
                <div className="mt-2">
                  <code className="block break-all bg-canvas p-2 font-mono text-xs">{state.link}</code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(state.link!).then(() => setCopied(true));
                    }}
                    className="mt-2 border border-ink/20 px-3 py-1.5 text-xs font-semibold uppercase tracking-widest hover:bg-canvas"
                  >
                    {copied ? "Copied ✓" : "Copy link"}
                  </button>
                </div>
              )}
            </div>
          )}
        </form>
      </section>

      <section>
        <h2 className="font-semibold">Invitations & scorekeepers</h2>
        {invitations.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No invitations yet.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {invitations.map((row) => {
              const status = invitationStatus(row);
              return (
                <li key={row.id} className="border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span
                      className={`border px-2 py-0.5 text-xs font-semibold uppercase tracking-widest ${CHIP[status]}`}
                    >
                      {INVITE_STATUS_LABELS[status]}
                    </span>
                    <span className="text-sm font-medium">{row.email ?? "Link-only invitation"}</span>
                    <span className="text-xs text-muted">
                      {row.scope === "matches"
                        ? `${row.matchIds.length} match${row.matchIds.length === 1 ? "" : "es"} assigned`
                        : "All matches"}
                    </span>
                    <span className="text-xs text-muted">
                      created {new Date(row.created_at).toLocaleDateString("en-GB")}
                    </span>
                    <span className="text-xs text-muted">
                      {row.email_sent_at
                        ? `emailed ${new Date(row.email_sent_at).toLocaleDateString("en-GB")}`
                        : "link only"}
                    </span>
                  </div>
                  <div className="mt-2">
                    <RowActions row={row} tournamentId={tournamentId} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
