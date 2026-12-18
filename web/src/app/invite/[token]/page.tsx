import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// The page renders from the invitation token in the URL — always dynamic.
export const instant = false;

export const metadata = {
  title: "Scorekeeper invitation — KHELAYON",
  robots: { index: false, follow: false },
};

type Preview = {
  ok: boolean;
  status: "invalid" | "expired" | "revoked" | "accepted" | "pending";
  scope?: string;
  tournament?: { name: string; sport: string; slug: string };
  invited_by?: string | null;
  expires_at?: string;
  matches?: {
    id: string;
    label: string;
    scheduled_at: string | null;
    home_name: string;
    away_name: string;
  }[];
};

const MESSAGES: Record<string, string> = {
  invalid: "This invitation link is not valid. Check the link, or ask the organizer to send a new one.",
  expired: "This invitation has expired. Ask the organizer to send a new link.",
  revoked: "This invitation was revoked by the organizer.",
  accepted: "This invitation has already been accepted.",
};

async function AcceptButton({ token }: { token: string }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return (
      <Link
        href={`/login?next=/invite/${encodeURIComponent(token)}`}
        className="inline-block bg-ink px-5 py-2.5 text-sm font-semibold text-canvas"
      >
        Sign in to accept
      </Link>
    );
  }
  const { InviteForm } = await import("./InviteForm");
  return <InviteForm token={token} />;
}

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!token || token.length < 20 || token.length > 120) notFound();

  const supabase = await createClient();
  const { data } = await supabase.rpc("public_scorekeeper_invite", {
    p_token: token,
  });
  const preview = (data ?? { ok: false, status: "invalid" }) as Preview;

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-5 py-10">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted">
        Scorekeeper invitation
      </p>
      {preview.status !== "pending" ? (
        <>
          <h1 className="mt-2 font-display text-3xl font-black">This link cannot be used</h1>
          <p className="mt-3 text-ink-2">{MESSAGES[preview.status] ?? MESSAGES.invalid}</p>
        </>
      ) : (
        <>
          <h1 className="mt-2 font-display text-3xl font-black">
            Score {preview.tournament?.name ?? "this tournament"}
          </h1>
          <p className="mt-3 text-ink-2">
            {preview.invited_by ? `${preview.invited_by} invited you` : "You were invited"} to be a
            scorekeeper for <strong>{preview.tournament?.name}</strong>
            {preview.tournament?.sport ? ` (${preview.tournament.sport})` : ""}.
          </p>
          {preview.scope === "matches" && (preview.matches?.length ?? 0) > 0 ? (
            <section className="mt-5 border border-line bg-surface p-5">
              <h2 className="text-sm font-semibold uppercase tracking-widest text-muted">
                Your assigned matches
              </h2>
              <ul className="mt-3 space-y-3">
                {preview.matches!.map((m) => (
                  <li key={m.id} className="border-b border-line pb-2 text-sm last:border-b-0">
                    <p className="font-medium">{m.label}</p>
                    <p className="text-ink-2">
                      {m.home_name} v {m.away_name}
                      {m.scheduled_at
                        ? ` · ${new Date(m.scheduled_at).toLocaleString("en-GB")}`
                        : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className="mt-5 border border-line bg-surface p-5 text-sm">
              Access covers <strong>every match</strong> in this tournament.
            </p>
          )}
          <p className="mt-4 text-xs text-muted">
            You can enter match events and scores for your assigned matches. Tournament settings,
            registrations, payments and results confirmation stay with the organizer.
            {preview.expires_at
              ? ` This invitation expires ${new Date(preview.expires_at).toLocaleString("en-GB")}.`
              : ""}
          </p>
          <div className="mt-6">
            <AcceptButton token={token} />
          </div>
        </>
      )}
    </main>
  );
}
