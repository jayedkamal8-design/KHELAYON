// PLACEHOLDER MARK: replace the "K" square with the final logo when it is ready.
export function Logo({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const mark = tone === "dark" ? "bg-ink text-accent" : "bg-accent text-night";
  const text = tone === "dark" ? "text-ink" : "text-white";
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        aria-hidden
        className={`flex h-8 w-8 items-center justify-center rounded-sm font-display text-xl font-black leading-none ${mark}`}
      >
        K
      </span>
      <span
        className={`font-display text-2xl font-extrabold leading-none tracking-wide ${text}`}
      >
        Khelayon
      </span>
    </span>
  );
}
