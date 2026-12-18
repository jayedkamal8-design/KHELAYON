/**
 * Validates an in-app redirect path from a "next" query parameter.
 *
 * The auth callback honours "next" so a user who started signing in from
 * (for example) a tournament registration page lands back there. Only
 * same-origin relative paths are accepted — a crafted link must never turn
 * the callback into an open redirect.
 */
export function sanitizeNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value.startsWith("/")) return null; // absolute URLs, "javascript:", etc.
  if (value.startsWith("//")) return null; // protocol-relative URL
  if (value.startsWith("/\\")) return null; // "/\evil.com" is treated as "//evil.com"
  if (value.includes("\\")) return null;
  if (/[\u0000-\u001f]/.test(value)) return null;
  // Belt and braces: resolve against a fixed base and require that the
  // result cannot escape that origin.
  try {
    const base = "https://khelayon.invalid";
    const url = new URL(value, base);
    if (url.origin !== base) return null;
  } catch {
    return null;
  }
  return value;
}
