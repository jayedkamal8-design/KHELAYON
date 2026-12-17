// Shared tournament banner: the organizer's 16:9 image, or a branded
// KHELAYON default. Used on the public tournament page, Explore cards and
// the organizer workspace so every surface crops the same way.

export function TournamentBanner({
  url,
  name,
  compact,
}: {
  url?: string | null;
  name: string;
  compact?: boolean;
}) {
  if (url) {
    return (
      <div className={`relative w-full overflow-hidden ${compact ? "aspect-[16/9]" : "aspect-[16/9] max-h-[320px]"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- remote storage image */}
        <img
          src={url}
          alt={`Banner for ${name}`}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </div>
    );
  }
  return <DefaultTournamentBanner name={name} compact={compact} />;
}

export function DefaultTournamentBanner({
  name,
  compact,
}: {
  name: string;
  compact?: boolean;
}) {
  return (
    <div
      className={`relative w-full overflow-hidden bg-night ${compact ? "aspect-[16/9]" : "aspect-[16/9] max-h-[320px]"}`}
      aria-hidden
    >
      <div className="absolute inset-0 bg-gradient-to-br from-night via-ink to-night" />
      <div
        className="absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            "repeating-linear-gradient(115deg, transparent 0 14px, rgba(255,255,255,0.06) 14px 15px)",
        }}
      />
      <div className="absolute inset-0 flex items-end justify-between gap-4 p-4 sm:p-6">
        <p className="font-display text-lg font-black uppercase leading-none tracking-widest text-white sm:text-2xl">
          <span className="text-accent">KHELAYON</span>
        </p>
        {!compact && (
          <p className="max-w-[60%] truncate text-right text-xs font-semibold uppercase tracking-widest text-white/70">
            {name}
          </p>
        )}
      </div>
    </div>
  );
}
