import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SERVER_COOKIE_OPTIONS } from "@/lib/supabase/cookies";

// Keeps the user signed in across visits: every request refreshes the
// Supabase session and re-issues the 30-day cookies (sliding expiry).
// Without this, sessions expired between visits and users had to sign in
// again each time.
export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
      cookieOptions: SERVER_COOKIE_OPTIONS,
    }
  );

  // Triggers token refresh when needed and persists the new cookies.
  // Auth gating stays in the dashboard layout (redirect to /login).
  await supabase.auth.getUser();

  return supabaseResponse;
}

export const config = {
  matcher: [
    // Everything except Next.js assets, images and files with extensions.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
