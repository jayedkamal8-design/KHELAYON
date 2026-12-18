import Image from "next/image";

/**
 * The original KHELAYON logo: the navy K-mark (web/public/khelayon-mark.png,
 * the real artwork — never redrawn) plus the Khelayon wordmark. `tone`
 * switches the wordmark color for light vs dark surfaces; the mark itself is
 * used exactly as designed on every surface.
 */
export function Logo({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const text = tone === "dark" ? "text-ink" : "text-white";
  return (
    <span className="inline-flex items-center gap-2.5">
      <Image
        src="/khelayon-mark.png"
        alt=""
        width={32}
        height={32}
        className="h-8 w-8"
      />
      <span
        className={`font-display text-2xl font-extrabold leading-none tracking-wide ${text}`}
      >
        Khelayon
      </span>
    </span>
  );
}
