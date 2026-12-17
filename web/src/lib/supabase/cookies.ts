// Long-lived auth cookies: the session survives browser restarts and visits
// for 30 days; src/proxy.ts re-issues them (sliding) on every request.
// NOTE: the Supabase JWT secret never lives in app code — it stays in the
// Supabase project. Persistence comes from refresh cookies, not from the JWT.
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

// For server clients and middleware (cookies set from HTTP responses).
export const SERVER_COOKIE_OPTIONS = {
  maxAge: SESSION_MAX_AGE,
  path: "/",
  sameSite: "lax" as const,
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
};

// For the browser client (document.cookie cannot set httpOnly).
export const BROWSER_COOKIE_OPTIONS = {
  maxAge: SESSION_MAX_AGE,
  path: "/",
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
};
