"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Contextual tab bar for a tournament workspace. Deep pages (an entry, a
 * match) keep their tab highlighted so the organizer always knows which
 * section of the tournament they are in.
 */
export function TournamentTabs({ id }: { id: string }) {
  const pathname = usePathname();
  const base = `/dashboard/tournaments/${id}`;

  const tabs: { href: string; label: string; match: (p: string) => boolean }[] =
    [
      { href: base, label: "Overview", match: (p) => p === base },
      {
        href: `${base}/entries`,
        label: "Registrations",
        match: (p) => p.startsWith(`${base}/entries`),
      },
      {
        href: `${base}/fixtures`,
        label: "Fixtures",
        match: (p) => p.startsWith(`${base}/fixtures`),
      },
      {
        href: `${base}/standings`,
        label: "Standings",
        match: (p) => p.startsWith(`${base}/standings`),
      },
      {
        href: `${base}/stats`,
        label: "Stats & awards",
        match: (p) => p.startsWith(`${base}/stats`),
      },
      {
        href: `${base}/edit`,
        label: "Settings",
        match: (p) => p.startsWith(`${base}/edit`),
      },
    ];

  return (
    <nav
      aria-label="Tournament sections"
      className="-mb-px flex gap-1 overflow-x-auto"
    >
      {tabs.map((tab) => {
        const active = tab.match(pathname);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap border-b-2 px-3 py-2.5 text-sm transition-colors ${
              active
                ? "border-accent font-semibold text-ink"
                : "border-transparent font-medium text-muted hover:text-ink"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
