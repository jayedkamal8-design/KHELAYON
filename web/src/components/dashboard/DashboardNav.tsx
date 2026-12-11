"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, Plus, Settings, Trophy } from "lucide-react";

const items = [
  { href: "/dashboard", label: "Overview", icon: LayoutGrid },
  { href: "/dashboard/tournaments", label: "Tournaments", icon: Trophy },
  { href: "/dashboard/tournaments/new", label: "New", icon: Plus },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  if (href === "/dashboard/tournaments/new") return pathname === href;
  if (href === "/dashboard/tournaments")
    return (
      pathname.startsWith("/dashboard/tournaments") &&
      pathname !== "/dashboard/tournaments/new"
    );
  return pathname === href;
}

export function SidebarNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Dashboard">
      <ul className="space-y-1">
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 border-l-2 px-3 py-2.5 text-sm font-medium ${
                  active
                    ? "border-accent bg-night-2 text-white"
                    : "border-transparent text-white/70 hover:text-white"
                }`}
              >
                <Icon size={18} aria-hidden />
                {label === "New" ? "New tournament" : label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function MobileTabs() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Dashboard"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-night-line bg-night lg:hidden"
    >
      <ul className="grid grid-cols-4">
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold ${
                  active ? "text-accent" : "text-white/70"
                }`}
              >
                <Icon size={20} aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
