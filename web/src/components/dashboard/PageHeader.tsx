import Link from "next/link";
import type { ReactNode } from "react";

export type Crumb = { label: string; href?: string };

/**
 * Consistent dashboard page header: breadcrumb, eyebrow, title, description
 * and right-aligned actions. Every global dashboard page uses this so titles,
 * spacing and back-navigation behave the same everywhere.
 */
export function PageHeader({
  breadcrumbs,
  eyebrow,
  title,
  description,
  actions,
}: {
  breadcrumbs?: Crumb[];
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-muted"
        >
          {breadcrumbs.map((crumb, i) => (
            <span key={crumb.label} className="flex items-center gap-1.5">
              {i > 0 && (
                <span aria-hidden className="text-line">
                  /
                </span>
              )}
              {crumb.href ? (
                <Link href={crumb.href} className="hover:text-ink">
                  {crumb.label}
                </Link>
              ) : (
                <span className="text-ink-2">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {eyebrow && (
            <p className="text-xs font-semibold uppercase tracking-widest text-muted">
              {eyebrow}
            </p>
          )}
          <h1
            className={`font-display text-4xl font-black uppercase tracking-tight sm:text-5xl ${
              eyebrow ? "mt-1" : ""
            }`}
          >
            {title}
          </h1>
          {description && (
            <p className="mt-2 max-w-2xl text-sm text-muted">{description}</p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        )}
      </div>
    </header>
  );
}
