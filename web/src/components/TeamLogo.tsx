/**
 * A team's uploaded logo, or absolutely nothing. No placeholder, no generic
 * icon, no broken image — when the team has no logo the surrounding layout
 * stays exactly as it was.
 */
export function TeamLogo({
  url,
  name,
  size = 32,
  className = "",
}: {
  url: string | null | undefined;
  name: string;
  size?: number;
  className?: string;
}) {
  if (!url) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={`${name} logo`}
      width={size}
      height={size}
      className={`shrink-0 border border-line object-cover ${className}`}
    />
  );
}
