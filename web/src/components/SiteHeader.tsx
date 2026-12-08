import Link from "next/link";
import { Menu } from "lucide-react";
import { Logo } from "./Logo";
import { ButtonLink } from "./Button";

const links = [
  { href: "#sports", label: "Sports" },
  { href: "#capabilities", label: "Capabilities" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#who", label: "Who it is for" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link href="/" aria-label="Khelayon home">
          <Logo />
        </Link>

        <nav className="hidden items-center gap-8 md:flex" aria-label="Main">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="text-sm text-ink-2 hover:text-ink"
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <ButtonLink href="/login" variant="ghost">
            Sign in
          </ButtonLink>
          <ButtonLink href="/login">Get started</ButtonLink>
        </div>

        <details className="relative md:hidden">
          <summary
            aria-label="Open menu"
            className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-lg border border-line bg-surface"
          >
            <Menu size={20} />
          </summary>
          <div className="absolute right-0 mt-2 w-64 rounded-xl border border-line bg-surface p-3 shadow-lg">
            <nav className="flex flex-col" aria-label="Mobile">
              {links.map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  className="rounded-lg px-3 py-2.5 text-sm text-ink-2 hover:bg-canvas"
                >
                  {l.label}
                </a>
              ))}
            </nav>
            <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
              <ButtonLink href="/login" variant="secondary">
                Sign in
              </ButtonLink>
              <ButtonLink href="/login">Get started</ButtonLink>
            </div>
          </div>
        </details>
      </div>
    </header>
  );
}
