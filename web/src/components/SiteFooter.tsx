import Link from "next/link";
import { Logo } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="overflow-hidden bg-night text-white">
      <div className="mx-auto max-w-6xl px-5 pt-14">
        <div className="flex flex-col gap-8 border-b border-night-line pb-10 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <Logo tone="light" />
            <p className="mt-4 max-w-xs text-sm text-white/70">
              Every Sport. Every Tournament. One Platform.
            </p>
          </div>
          <nav
            aria-label="Footer"
            className="grid grid-cols-2 gap-x-12 gap-y-3 text-sm"
          >
            <Link href="/#sports" className="text-white/70 hover:text-white">
              Sports
            </Link>
            <Link href="/#capabilities" className="text-white/70 hover:text-white">
              Capabilities
            </Link>
            <Link href="/#how-it-works" className="text-white/70 hover:text-white">
              How it works
            </Link>
            <Link href="/login" className="text-white/70 hover:text-white">
              Sign in
            </Link>
          </nav>
        </div>
        <div className="flex flex-col gap-1 py-5 text-xs text-white/60 sm:flex-row sm:justify-between">
          <p>© 2026 Khelayon</p>
          <p lang="bn">খেলায়ন</p>
        </div>
      </div>
      <p
        aria-hidden
        className="translate-y-[10%] select-none whitespace-nowrap text-center font-display text-[24vw] font-black uppercase leading-[0.8] tracking-tight text-night-2 sm:text-[19vw]"
      >
        Khelayon
      </p>
    </footer>
  );
}
