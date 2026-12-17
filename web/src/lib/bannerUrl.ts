// Banner URL helpers — plain server module (NOT a "use server" action file:
// sync helpers cannot live there, and removal must never be client-callable).

// A banner URL saved into tournaments.banner_url must point at the media
// bucket inside either the CALLER's own folder or the TOURNAMENT's folder —
// never anyone else's.
export function isBannerUrlFor(
  url: string,
  userId: string,
  tournamentId?: string | null
): boolean {
  if (!url.startsWith("https://") || !url.includes("/storage/v1/object/public/media/tournaments/")) {
    return false;
  }
  const allowed = [`/tournaments/${userId}/`];
  if (tournamentId) allowed.push(`/tournaments/${tournamentId}/`);
  return allowed.some((seg) => url.includes(seg));
}

// Best-effort removal of a stored banner object (replace/remove/delete).
// Failures are non-fatal: the database row is the source of truth. Storage
// policies only allow deleting media the caller manages anyway.
export async function removeBannerObject(url: string | null | undefined): Promise<void> {
  if (!url || !url.startsWith("https://")) return;
  const marker = "/storage/v1/object/public/media/";
  const idx = url.indexOf(marker);
  if (idx === -1) return;
  const path = decodeURIComponent(url.slice(idx + marker.length).split("?")[0]);
  if (!path.startsWith("tournaments/")) return;
  try {
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    await supabase.storage.from("media").remove([path]);
  } catch {
    // Non-fatal.
  }
}
