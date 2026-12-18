"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  RESEND_COOLDOWN_SECONDS,
  describeOtpError,
  type OtpError,
} from "@/lib/authOtp";
import { Button } from "@/components/Button";
import { Logo } from "@/components/Logo";

export function VerifyScreen({ email, next }: { email: string; next: string | null }) {
  const [error, setError] = useState<OtpError | null>(null);
  const [notice, setNotice] = useState("");
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);

  // Resend cooldown countdown (starts when the screen opens — a link was
  // just requested on the sign-in page).
  useEffect(() => {
    const t = setInterval(() => {
      setCooldown((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  async function resend() {
    if (cooldown > 0 || resending) return;
    setResending(true);
    setError(null);
    setNotice("");
    const base = `${window.location.origin}/auth/callback`;
    const supabase = createClient();
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: next ? `${base}?next=${encodeURIComponent(next)}` : base,
      },
    });
    setResending(false);
    if (otpError) {
      setError(describeOtpError(otpError, "send"));
      return;
    }
    setNotice("New sign-in link sent — check your inbox.");
    setCooldown(RESEND_COOLDOWN_SECONDS);
  }

  const differentEmailHref = next
    ? `/login?next=${encodeURIComponent(next)}`
    : "/login";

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
            Check your inbox
          </h1>
          <p className="mt-2 text-sm text-muted">
            Check your inbox and click the sign-in link to continue. We sent it
            to{" "}
            <span className="font-semibold text-ink">{email || "your email"}</span>.
            The link can only be used once.
          </p>

          <div
            id="auth-message"
            role="status"
            aria-live="polite"
            className="mt-4 min-h-[2.5rem]"
          >
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error.message}
              </p>
            )}
            {!error && notice && (
              <p className="text-sm text-success">{notice}</p>
            )}
          </div>

          <div className="mt-2 flex flex-col gap-2 text-sm">
            <Button
              type="button"
              size="lg"
              className="w-full"
              onClick={resend}
              disabled={cooldown > 0 || resending}
            >
              {resending
                ? "Sending…"
                : cooldown > 0
                  ? `Resend link in ${cooldown}s`
                  : "Resend sign-in link"}
            </Button>
            <Link href={differentEmailHref} className="self-start text-muted underline">
              Use a different email
            </Link>
          </div>

          <p className="mt-6 text-xs text-muted">
            The link opens this site and signs you in automatically. You can
            close this page.
          </p>
        </div>
      </div>
    </main>
  );
}
