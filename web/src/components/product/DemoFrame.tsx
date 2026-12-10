import type { ReactNode } from "react";

export function DemoFrame({
  children,
  caption = "Sample data for illustration. Not a real tournament.",
  dark = false,
  className = "",
}: {
  children: ReactNode;
  caption?: string;
  dark?: boolean;
  className?: string;
}) {
  return (
    <figure className={className}>
      <div
        className={`relative rounded-sm border border-dashed ${
          dark ? "border-white/30 bg-night-2" : "border-ink/30 bg-surface"
        }`}
      >
        <span
          className={`absolute -top-3 left-4 px-2 py-0.5 text-[11px] font-bold uppercase tracking-widest ${
            dark ? "bg-white text-night" : "bg-ink text-white"
          }`}
        >
          Demo data
        </span>
        <div className="p-3 pt-5 sm:p-5 sm:pt-6">{children}</div>
      </div>
      <figcaption
        className={`mt-3 text-xs ${dark ? "text-white/65" : "text-muted"}`}
      >
        {caption}
      </figcaption>
    </figure>
  );
}
