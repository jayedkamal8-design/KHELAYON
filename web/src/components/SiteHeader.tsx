import Link from "next/link";
import { Menu } from "lucide-react";
import { Logo } from "./Logo";
import { ButtonLink } from "./Button";

const links = [
  { href: "/explore", label: "Explore tournaments" },
  { href: "/#sports", label: "Sports" },
  { href: "/#capabilities", label: "Capabilities" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#who", label: "Who it is for" },
];

export function SiteHeader({ tone = "light" }: { tone?: "light" | "dark" }) {
  const dark = tone === "dark";
  return (
    <header
      className={`sticky top-0 z-40 border-b ${
        dark
          ? "border-night-line bg-night text-white"
          : "border-line bg-canvas text-ink"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link href="/" aria-label="Khelayon home">
          <Logo tone={dark ? "light" : "dark"} />
        </Link>

        <nav className="hidden items-center gap-6 lg:flex" aria-label="Main">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`text-[11px] font-semibold uppercase tracking-widest ${
                dark
                  ? "text-white/75 hover:text-white"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <ButtonLink href="/login" variant={dark ? "inverse" : "ghost"}>
            Sign in
          </ButtonLink>
          <ButtonLink href="/login" variant="accent">
            Get started
          </ButtonLink>
        </div>

        <details className="relative md:hidden">
          <summary
            aria-label="Open menu"
            className={`flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-sm border ${
              dark ? "border-white/25 text-white" : "border-line bg-surface"
            }`}
          >
            <Menu size={20} />
          </summary>
          <div className="absolute right-0 mt-2 w-64 rounded-sm border border-line bg-surface p-3 text-ink shadow-lg">
            <nav className="flex flex-col" aria-label="Mobile">
              {links.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="rounded-sm px-3 py-2.5 text-sm font-medium text-ink-2 hover:bg-canvas"
                >
                  {l.label}
                </Link>
              ))}
            </nav>
            <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
              <ButtonLink href="/login" variant="secondary">
                Sign in
              </ButtonLink>
              <ButtonLink href="/login" variant="accent">
                Get started
              </ButtonLink>
            </div>
          </div>
        </details>
      </div>
    </header>
  );
}
