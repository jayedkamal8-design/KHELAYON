import { createClient as createSupabaseClient } from "@supabase/supabase-js";

/**
 * Cookie-free public client for anonymous read-only data (explore, public
 * tournament pages, public APIs).
 *
 * Why this exists: the cookie-based server client (lib/supabase/server)
 * initialises Supabase Auth against the request cookies, and the auth session
 * loader calls Date.now(). During Next.js 16 static/prerender that is an
 * "unstable value" and the render fails — the exact production incident on
 * /explore. Public reads never need a session: RLS serves published data to
 * the anon role, so no auth client must be constructed at all. This client
 * persists nothing and refreshes nothing, which also makes it build-safe.
 */
export function createPublicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be set (build and runtime)"
    );
  }
  return createSupabaseClient(
    url,
    key,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    }
  );
}
