/**
 * Safe server-side diagnostics for Supabase query failures.
 *
 * Production error 328613613 ("Could not load public tournaments") hid the
 * real PostgREST failure behind a generic message. These helpers log the
 * useful schema-level metadata (error code, message, details, hint) so the
 * Vercel function logs identify the actual cause.
 *
 * Safety rules:
 * - For READ/query failures only (schema and permission errors carry no
 *   personal data). Never use for auth, registration or payment writes,
 *   whose messages can embed user values.
 * - Never pass credentials, access tokens or row data here.
 * - Every field is truncated so a hostile error string cannot smuggle bulk
 *   data into the logs.
 */

export type SupabaseQueryError = {
  code?: string | null;
  message?: string;
  details?: string | null;
  hint?: string | null;
};

const CLIP = 240;

function clip(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length === 0) return undefined;
  return value.length > CLIP ? `${value.slice(0, CLIP)}…` : value;
}

export function logSupabaseError(scope: string, error: SupabaseQueryError): void {
  const payload: Record<string, string> = {};
  const code = clip(error.code ?? undefined);
  if (code) payload.code = code;
  const message = clip(error.message);
  if (message) payload.message = message;
  const details = clip(error.details);
  if (details) payload.details = details;
  const hint = clip(error.hint);
  if (hint) payload.hint = hint;
  console.error(`[supabase] ${scope} failed: ${JSON.stringify(payload)}`);
}

/**
 * Log the real failure, then throw with the error code appended so the
 * production error log (and its digest) points at the underlying cause while
 * the user-facing sentence stays the same.
 */
export function supabaseLoadError(
  scope: string,
  error: SupabaseQueryError,
  fallback: string
): Error {
  logSupabaseError(scope, error);
  return new Error(`${fallback} (${error.code ?? "unknown error"})`);
}
