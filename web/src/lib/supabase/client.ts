import { createBrowserClient } from "@supabase/ssr";
import { BROWSER_COOKIE_OPTIONS } from "@/lib/supabase/cookies";

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { cookieOptions: BROWSER_COOKIE_OPTIONS }
  );
}
