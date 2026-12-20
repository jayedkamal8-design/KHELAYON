"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS: { seg: string; label: string }[] = [
  { seg: "", label: "Overview" },
  { seg: "fixtures", label: "Fixtures" },
  { seg: "standings", label: "Standings" },
  { seg: "results", label: "Results" },
  { seg: "stats", label: "Stats" },
  { seg: "live", label: "Live" },
];

/** Sticky section tabs for the public tournament pages. */
export function PublicNav({ slug }: { slug: string }) {
  const pathname = usePathname();
  const base = `/t/${slug}`;

  return (
    <nav
      aria-label="Tournament sections"
      className="sticky top-0 z-10 border-b border-line bg-canvas/95 backdrop-blur"
    >
      <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3">
        {TABS.map(({ seg, label }) => {
          const href = seg ? `${base}/${seg}` : base;
          const active = seg ? pathname === href : pathname === base;
          return (
            <Link
              key={label}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`whitespace-nowrap border-b-2 px-3 py-3 text-sm transition-colors ${
                active
                  ? "border-ink font-semibold text-ink"
                  : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
