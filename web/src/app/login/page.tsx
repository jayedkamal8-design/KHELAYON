"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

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
    <main className="flex min-h-screen flex-col items-center justify-center bg-white px-6 text-center">
      <h1 className="text-3xl font-bold text-gray-900">Sign in to KHELAYON</h1>
      <p className="mt-3 max-w-sm text-gray-600">
        Use your Google account to manage your tournaments.
      </p>
      <button
        onClick={signInWithGoogle}
        disabled={busy}
        className="mt-8 rounded-lg bg-gray-900 px-6 py-3 text-white disabled:opacity-60"
      >
        {busy ? "Opening Google..." : "Continue with Google"}
      </button>
      {message && <p className="mt-4 text-sm text-red-600">{message}</p>}
    </main>
  );
}
