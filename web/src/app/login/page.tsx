"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { describeOtpError, type OtpError } from "@/lib/authOtp";
import { Button } from "@/components/Button";
import { Field, inputClass } from "@/components/dashboard/FormField";
import { Logo } from "@/components/Logo";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [sendingCode, setSendingCode] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<OtpError | null>(null);

  // Email + verification code (Supabase native email OTP). The code itself is
  // requested here and confirmed on /login/verify — never handled by us.
  async function sendCode(e: FormEvent) {
    e.preventDefault();
    setSendingCode(true);
    setError(null);
    const supabase = createClient();
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true },
    });
    if (otpError) {
      setError(describeOtpError(otpError, "send"));
      setSendingCode(false);
      return;
    }
    // Same confirmation path regardless of whether the account exists —
    // never reveals whether an email is registered.
    router.push(`/login/verify?email=${encodeURIComponent(email.trim())}`);
  }

  async function signInWithGoogle() {
    setGoogleBusy(true);
    setError(null);
    const supabase = createClient();
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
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

          <form onSubmit={sendCode} className="mt-6 space-y-4">
            <Field label="Email address" htmlFor="email">
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                disabled={sendingCode || googleBusy}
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
              disabled={sendingCode || googleBusy || email.trim() === ""}
            >
              {sendingCode ? "Sending code…" : "Send verification code"}
            </Button>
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
            disabled={busyDisabled(googleBusy, sendingCode)}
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

function busyDisabled(googleBusy: boolean, sendingCode: boolean) {
  return googleBusy || sendingCode;
}
