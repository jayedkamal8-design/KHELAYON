"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/Button";
import { idleState, type ActionState } from "@/lib/formState";
import { setTournamentStatus } from "./actions";

export function PublishControls({
  id,
  status,
  slug,
}: {
  id: string;
  status: string;
  slug: string;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    setTournamentStatus,
    idleState
  );
  const [confirming, setConfirming] = useState(false);
  const published = status === "published";
  const target = published ? "draft" : "published";

  return (
    <section
      aria-labelledby="visibility"
      className="border border-line bg-surface p-5"
    >
      <h2 id="visibility" className="font-semibold">
        Visibility
      </h2>

      {published ? (
        <p className="mt-1 text-sm text-ink-2">
          Published. Anyone with the link can see the public page:{" "}
          <Link href={`/t/${slug}`} className="font-semibold underline">
            /t/{slug}
          </Link>
        </p>
      ) : (
        <p className="mt-1 text-sm text-ink-2">
          Draft. Only you can see this tournament.
        </p>
      )}

      {!confirming ? (
        <div className="mt-4">
          <Button
            type="button"
            variant={published ? "secondary" : "accent"}
            onClick={() => setConfirming(true)}
          >
            {published ? "Unpublish..." : "Publish..."}
          </Button>
        </div>
      ) : (
        <form action={formAction} className="mt-4">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="status" value={target} />
          <p className="max-w-xl text-sm text-ink-2">
            {published
              ? "Unpublishing hides the public page. The tournament and its details stay saved."
              : "Publishing makes these details visible to anyone with the link: name, description, dates, registration deadline, entry fee and fee notes, and venue information. Once fixtures exist, the names of teams and players in the fixtures are public too. Phone numbers and payments are never shown."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              key="confirm"
              type="submit"
              variant={published ? "primary" : "accent"}
              disabled={pending}
            >
              {pending
                ? "Saving..."
                : published
                  ? "Unpublish"
                  : "Publish tournament"}
            </Button>
            <Button
              key="cancel"
              type="button"
              variant="secondary"
              onClick={() => setConfirming(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`mt-3 text-sm font-semibold ${
            state.ok ? "text-success" : "text-danger"
          }`}
        >
          {state.message}
        </p>
      )}
    </section>
  );
}
