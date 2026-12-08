// PLACEHOLDER MARK: replace the "K" square with the final logo when it is ready.
export function Logo({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const mark =
    tone === "dark" ? "bg-ink text-accent" : "bg-accent text-ink";
  const text = tone === "dark" ? "text-ink" : "text-white";
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        aria-hidden
        className={`flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold ${mark}`}
      >
        K
      </span>
      <span className={`text-lg font-semibold tracking-tight ${text}`}>
        Khelayon
      </span>
    </span>
  );
}
