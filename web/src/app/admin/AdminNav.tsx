"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const GROUPS: { label: string; items: { href: string; label: string; exact?: boolean }[] }[] = [
  {
    label: "Platform",
    items: [
      { href: "/admin", label: "Overview", exact: true },
      { href: "/admin/users", label: "Users" },
      { href: "/admin/users?role=organizer", label: "Organizers" },
      { href: "/admin/users?role=player", label: "Players" },
      { href: "/admin/organizations", label: "Organizations" },
      { href: "/admin/tournaments", label: "Tournaments" },
    ],
  },
  {
    label: "Commerce",
    items: [
      { href: "/admin/subscriptions", label: "Subscriptions" },
      { href: "/admin/pricing", label: "Pricing & plans" },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/admin/storage", label: "Storage usage" },
      { href: "/admin/reports", label: "Reports & moderation" },
      { href: "/admin/activity", label: "Activity log" },
      { href: "/admin/settings", label: "Platform settings" },
    ],
  },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="space-y-6">
      {GROUPS.map((g) => (
        <div key={g.label}>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted">{g.label}</p>
          <ul className="mt-2 space-y-1">
            {g.items.map((item) => {
              const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`block border-l-2 px-3 py-1.5 text-sm font-semibold ${
                      active
                        ? "border-accent bg-accent/10 text-ink"
                        : "border-transparent text-ink-2 hover:border-line hover:text-ink"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <div className="border-t border-line pt-4">
        <Link href="/dashboard" className="block px-3 text-sm font-semibold text-ink-2 underline">
          ← Back to KHELAYON
        </Link>
      </div>
    </nav>
  );
}
