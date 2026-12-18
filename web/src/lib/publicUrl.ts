/**
 * Canonical public tournament URL construction.
 *
 * Every public link and QR code goes through this module so a null, empty or
 * malformed slug can never produce /t/null, /t/undefined or an internal
 * dashboard URL. Returns null when no valid destination exists — callers must
 * show an error state instead of generating a QR code.
 */

export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// Literal coercion artefacts must never become a public URL.
const RESERVED = new Set(["null", "undefined", "nan"]);

export function isValidTournamentSlug(slug: unknown): slug is string {
  return (
    typeof slug === "string" &&
    slug.length > 0 &&
    slug.length <= 80 &&
    !RESERVED.has(slug.toLowerCase()) &&
    SLUG_RE.test(slug)
  );
}

/** In-app path of the public tournament page, or null if the slug is invalid. */
export function publicTournamentPath(slug: unknown): string | null {
  if (!isValidTournamentSlug(slug)) return null;
  return `/t/${slug}`;
}

/** Absolute public URL, or null if the slug is invalid. */
export function publicTournamentUrl(origin: string, slug: unknown): string | null {
  const path = publicTournamentPath(slug);
  if (!path) return null;
  const base = origin.replace(/\/+$/, "");
  return `${base}${path}`;
}
