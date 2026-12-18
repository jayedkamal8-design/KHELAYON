"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { describeOtpError, type OtpError } from "@/lib/authOtp";
import { Button } from "@/components/Button";
import { Field, inputClass } from "@/components/dashboard/FormField";
import { Logo } from "@/components/Logo";

// Banners shown when /auth/callback bounces a failed magic link back here.
const LINK_ERRORS: Record<string, string> = {
  expired:
    "That sign-in link expired or was already used. Send a new one to continue.",
  invalid:
    "That sign-in link was invalid or already used. Send a new one to continue.",
  generic: "Sign-in could not be completed. Please try again.",
};

function callbackUrl(next: string | null) {
  const base = `${window.location.origin}/auth/callback`;
  return next ? `${base}?next=${encodeURIComponent(next)}` : base;
}

export function LoginScreen({ next, linkErrorKind }: { next: string | null; linkErrorKind: string | null }) {
  const router = useRouter();
  const linkError = (linkErrorKind && LINK_ERRORS[linkErrorKind]) || null;

  const [email, setEmail] = useState("");
  const [sendingLink, setSendingLink] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<OtpError | null>(null);

  // Email sign-in uses Supabase's native magic link (signInWithOtp). The
  // emailed link is verified by Supabase and lands on /auth/callback, which
  // exchanges it for a server-verified session — nothing is checked here.
  async function sendLink(e: FormEvent) {
    e.preventDefault();
    setSendingLink(true);
    setError(null);
    const supabase = createClient();
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        shouldCreateUser: true,
        emailRedirectTo: callbackUrl(next),
      },
    });
    if (otpError) {
      setError(describeOtpError(otpError, "send"));
      setSendingLink(false);
      return;
    }
    // Same confirmation path regardless of whether the account exists —
    // never reveals whether an email is registered.
    const params = new URLSearchParams({ email: email.trim() });
    if (next) params.set("next", next);
    router.push(`/login/verify?${params.toString()}`);
  }

  async function signInWithGoogle() {
    setGoogleBusy(true);
    setError(null);
    const supabase = createClient();
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callbackUrl(next) },
    });
    if (oauthError) {
      setError({ kind: "generic", message: "Sign-in could not start. Please try again." });
      setGoogleBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col bg-canvas">
      <div className="mx-auto w-full max-w-6xl px-5 py-5">
        <Link href="/" aria-label="Khelayon home">
          <Logo />
        </Link>
      </div>
      <div className="flex flex-1 items-center justify-center px-5 pb-20">
        <div className="w-full max-w-sm rounded-xl border border-line bg-surface p-8 shadow-sm">
          <h1 className="text-xl font-semibold tracking-tight">
            Sign in to Khelayon
          </h1>
          <p className="mt-2 text-sm text-muted">
            Use your email address or your Google account to manage your
            tournaments.
          </p>

          {linkError && (
            <p role="alert" className="mt-4 text-sm text-danger">
              {linkError}
            </p>
          )}

          <form onSubmit={sendLink} className="mt-6 space-y-4">
            <Field label="Email address" htmlFor="email">
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                disabled={sendingLink || googleBusy}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
                placeholder="you@example.com"
              />
            </Field>
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={sendingLink || googleBusy || email.trim() === ""}
            >
              {sendingLink ? "Sending…" : "Send sign-in link"}
            </Button>
            <p className="text-xs text-muted">
              We&apos;ll email you a link that signs you in — no password
              needed.
            </p>
          </form>

          <div className="my-6 flex items-center gap-3" aria-hidden>
            <span className="h-px flex-1 bg-line" />
            <span className="text-xs font-semibold uppercase tracking-widest text-muted">
              or
            </span>
            <span className="h-px flex-1 bg-line" />
          </div>

          <Button
            onClick={signInWithGoogle}
            disabled={googleBusy || sendingLink}
            size="lg"
            className="w-full"
          >
            {googleBusy ? "Opening Google..." : "Continue with Google"}
          </Button>

          {error && (
            <p role="alert" className="mt-4 text-sm text-danger">
              {error.message}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
