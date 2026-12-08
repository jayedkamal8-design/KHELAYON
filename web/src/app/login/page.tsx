"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/Button";
import { Logo } from "@/components/Logo";

export default function LoginPage() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function signInWithGoogle() {
    setBusy(true);
    setMessage("");
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setMessage("Sign-in could not start. Please try again.");
      setBusy(false);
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
            Use your Google account to manage your tournaments.
          </p>
          <Button
            onClick={signInWithGoogle}
            disabled={busy}
            size="lg"
            className="mt-6 w-full"
          >
            {busy ? "Opening Google..." : "Continue with Google"}
          </Button>
          {message && (
            <p role="alert" className="mt-4 text-sm text-danger">
              {message}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
