// Shared tournament banner: the organizer's custom image (with the studio's
// crop anchor) or the automatic generated design. Used on the public page,
// Explore cards, the organizer workspace and previews — never blank.

import { GeneratedBanner, type BannerSource } from "./GeneratedBanner";

export function TournamentBanner({
  t,
  compact,
  thumb,
}: {
  t: BannerSource;
  compact?: boolean;
  thumb?: boolean;
}) {
  const url = thumb ? t.banner_thumb_url || t.banner_url : t.banner_url;
  if (url) {
    const cfg = (t.banner_config ?? {}) as { objectPosition?: string };
    return (
      <div
        className={`relative w-full overflow-hidden ${thumb ? "aspect-[16/9]" : compact ? "aspect-[16/9]" : "aspect-[16/9] max-h-[340px]"}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- remote storage image */}
        <img
          src={url}
          alt={`Banner for ${t.name}`}
          className="h-full w-full object-cover"
          style={{ objectPosition: cfg.objectPosition ?? "50% 50%" }}
          loading="lazy"
        />
      </div>
    );
  }
  return <GeneratedBanner t={t} compact={compact} thumb={thumb} />;
}
