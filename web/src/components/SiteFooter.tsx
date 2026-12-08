import { Logo } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Logo />
          <p className="mt-3 text-sm text-muted">
            Every Sport. Every Tournament. One Platform.
          </p>
        </div>
        <p className="text-sm text-muted">
          <span lang="bn">খেলায়ন</span> · © 2026 Khelayon
        </p>
      </div>
    </footer>
  );
}
