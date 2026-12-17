/** Shimmering placeholder block. */
export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`animate-pulse rounded bg-ink/10 ${className}`}
    />
  );
}

/**
 * Loading skeleton for list pages (header, toolbar, rows) — shown by
 * route-level loading.tsx files while server data streams in.
 */
export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-10 w-56" />
        </div>
        <Skeleton className="h-10 w-36" />
      </div>
      <div className="border-b border-ink/20 pb-2">
        <Skeleton className="h-3 w-full max-w-lg" />
      </div>
      <ul className="space-y-0">
        {Array.from({ length: rows }, (_, i) => (
          <li
            key={i}
            className="flex items-center gap-4 border-b border-line py-4"
          >
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="hidden h-4 w-28 sm:block" />
            <Skeleton className="h-4 w-20" />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Loading skeleton for a tournament detail page (title, stats, rows). */
export function DetailSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading">
      <div className="space-y-3">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-4 w-52" />
      </div>
      <div className="grid gap-px bg-line sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="space-y-2 bg-canvas p-4">
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-3 w-24" />
          </div>
        ))}
      </div>
      <ListSkeleton rows={5} />
    </div>
  );
}
