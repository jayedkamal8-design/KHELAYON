import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { sanitizeNextPath } from "@/lib/safeNext";

/**
 * Magic link / OAuth landing route.
 *
 * Supabase verifies the emailed link (or Google's OAuth code) and redirects
 * here with a one-time ?code=. We exchange it server-side for a real session
 * in the auth cookies — the app never sees or trusts the link token itself.
 *
 * `?next=` (same-origin relative path only) preserves where the user was
 * heading — e.g. back to a tournament registration page.
 */

function loginErrorRedirect(origin: string, error: string, next: string | null) {
  const params = new URLSearchParams({ error });
  if (next) params.set("next", next);
  return NextResponse.redirect(`${origin}/login?${params.toString()}`);
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = sanitizeNextPath(searchParams.get("next"));
  const errorCode = searchParams.get("error_code") ?? searchParams.get("error");

  // Expired or already-used links arrive here without a code: Supabase
  // appends error / error_code to the redirect instead.
  if (!code) {
    if (!errorCode) return NextResponse.redirect(`${origin}/login`);
    const expired = /otp_expired|expired/i.test(errorCode);
    return loginErrorRedirect(origin, expired ? "expired" : "invalid", next);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    const expired = /expired/i.test(error.message ?? "");
    return loginErrorRedirect(origin, expired ? "expired" : "invalid", next);
  }

  // Server-verified session is now in the auth cookies; the dashboard's
  // server-side checks pick it up from here.
  return NextResponse.redirect(new URL(next ?? "/dashboard", origin));
}
