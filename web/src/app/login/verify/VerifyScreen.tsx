"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  RESEND_COOLDOWN_SECONDS,
  describeOtpError,
  type OtpError,
} from "@/lib/authOtp";
import { Button } from "@/components/Button";
import { Field, inputClass } from "@/components/dashboard/FormField";
import { Logo } from "@/components/Logo";

type Status = "idle" | "verifying" | "verified";

export function VerifyScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const email = (params.get("email") ?? "").trim();

  const [code, setCode] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<OtpError | null>(null);
  const [notice, setNotice] = useState("");
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const codeRef = useRef<HTMLInputElement>(null);

  // Resend cooldown countdown (starts when the screen opens — the code was
  // just requested on the sign-in page).
  useEffect(() => {
    const t = setInterval(() => {
      setCooldown((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  async function verify(e: FormEvent) {
    e.preventDefault();
    const token = code.trim();
    if (!/^\d{6}$/.test(token)) {
      setError({ kind: "invalid", message: "Enter the 6-digit code from the email." });
      codeRef.current?.focus();
      return;
    }
    setStatus("verifying");
    setError(null);
    setNotice("");
    const supabase = createClient();
    const { error: verifyError } = await supabase.auth.verifyOtp({
      email,
      token,
      type: "email",
    });
    if (verifyError) {
      setStatus("idle");
      setError(describeOtpError(verifyError, "verify"));
      codeRef.current?.focus();
      return;
    }
    // Supabase has verified the code server-side and issued a real session
    // (stored in auth cookies). The dashboard's server-side checks pick it up.
    setStatus("verified");
    setNotice("Verified — opening your dashboard…");
    router.push("/dashboard");
    router.refresh();
  }

  async function resend() {
    if (cooldown > 0 || resending) return;
    setResending(true);
    setError(null);
    setNotice("");
    const supabase = createClient();
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true },
    });
    setResending(false);
    if (otpError) {
      setError(describeOtpError(otpError, "send"));
      return;
    }
    setNotice("New code sent — check your inbox.");
    setCooldown(RESEND_COOLDOWN_SECONDS);
    codeRef.current?.focus();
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
            Enter verification code
          </h1>
          <p className="mt-2 text-sm text-muted">
            We sent a 6-digit code to{" "}
            <span className="font-semibold text-ink">{email || "your email"}</span>.
            It expires in a few minutes.
          </p>

          <form onSubmit={verify} className="mt-6 space-y-4">
            <Field label="Verification code" htmlFor="code">
              <input
                ref={codeRef}
                id="code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={6}
                required
                autoFocus
                disabled={status !== "idle"}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className={inputClass + " text-center text-lg tracking-[0.5em]"}
                placeholder="123456"
                aria-describedby="auth-message"
              />
            </Field>
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={status !== "idle" || code.trim().length !== 6}
            >
              {status === "verifying"
                ? "Verifying…"
                : status === "verified"
                  ? "Verified"
                  : "Verify and sign in"}
            </Button>
          </form>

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
            <button
              type="button"
              onClick={resend}
              disabled={cooldown > 0 || resending || status !== "idle"}
              className="self-start font-semibold text-ink underline disabled:text-muted disabled:no-underline"
            >
              {resending
                ? "Sending…"
                : cooldown > 0
                  ? `Resend code in ${cooldown}s`
                  : "Resend code"}
            </button>
            <Link href="/login" className="self-start text-muted underline">
              Use a different email
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
