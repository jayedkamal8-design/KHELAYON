"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  CalendarDays,
  Compass,
  Image as ImageIcon,
  LayoutGrid,
  Radio,
  Settings,
  Trophy,
  type LucideIcon,
} from "lucide-react";

type Item = {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  soon?: boolean;
};

const groups: { title: string; items: Item[] }[] = [
  {
    title: "Organize",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutGrid, exact: true },
      { href: "/dashboard/tournaments", label: "My tournaments", icon: Trophy },
      { href: "/explore", label: "Explore", icon: Compass, exact: true },
    ],
  },
  {
    title: "Operate",
    items: [
      {
        href: "/dashboard/fixtures",
        label: "Fixtures & schedule",
        icon: CalendarDays,
        exact: true,
      },
      {
        href: "/dashboard/matches",
        label: "Live scoring",
        icon: Radio,
        exact: true,
      },
      {
        href: "/dashboard/standings",
        label: "Results & standings",
        icon: BarChart3,
        exact: true,
      },
    ],
  },
  {
    title: "Workspace",
    items: [
      {
        href: "/dashboard/settings",
        label: "Profile & settings",
        icon: Settings,
        exact: true,
      },
      { href: "#", label: "Media studio", icon: ImageIcon, soon: true },
      { href: "#", label: "Notifications", icon: Bell, soon: true },
    ],
  },
];

function isActive(pathname: string, item: Item): boolean {
  if (item.soon) return false;
  if (item.exact) return pathname === item.href;
  if (item.href === "/dashboard/tournaments") {
    return (
      pathname.startsWith("/dashboard/tournaments") &&
      pathname !== "/dashboard/tournaments/new"
    );
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function NavIcon({ icon: Icon, size = 18 }: { icon: LucideIcon; size?: number }) {
  return <Icon size={size} aria-hidden />;
}

export function SidebarNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Dashboard" className="space-y-6">
      {groups.map((group) => (
        <div key={group.title}>
          <p className="px-3 text-[11px] font-semibold uppercase tracking-widest text-white/45">
            {group.title}
          </p>
          <ul className="mt-2 space-y-1">
            {group.items.map((item) => {
              if (item.soon) {
                return (
                  <li key={item.label}>
                    <span
                      aria-disabled
                      className="flex items-center gap-3 border-l-2 border-transparent px-3 py-2 text-sm font-medium text-white/35"
                    >
                      <NavIcon icon={item.icon} />
                      {item.label}
                      <span className="ml-auto rounded-sm border border-white/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-white/40">
                        Soon
                      </span>
                    </span>
                  </li>
                );
              }
              const active = isActive(pathname, item);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 border-l-2 px-3 py-2 text-sm font-medium transition-colors ${
                      active
                        ? "border-accent bg-night-2 text-white"
                        : "border-transparent text-white/70 hover:text-white"
                    }`}
                  >
                    <NavIcon icon={item.icon} />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

const mobileItems: Item[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutGrid, exact: true },
  { href: "/dashboard/tournaments", label: "Tournaments", icon: Trophy },
  { href: "/dashboard/fixtures", label: "Fixtures", icon: CalendarDays, exact: true },
  { href: "/dashboard/settings", label: "Settings", icon: Settings, exact: true },
];

export function MobileTabs() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Dashboard"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-night-line bg-night lg:hidden"
    >
      <ul className="grid grid-cols-4">
        {mobileItems.map((item) => {
          const active = isActive(pathname, item);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold ${
                  active ? "text-accent" : "text-white/70"
                }`}
              >
                <NavIcon icon={item.icon} size={20} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
