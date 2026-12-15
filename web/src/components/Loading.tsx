// Sporty page-loading indicator: a bouncing, spinning ball.
export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 py-8" role="status" aria-live="polite">
      <span className="kh-ball" aria-hidden="true" />
      <span className="text-xs font-semibold uppercase tracking-widest text-muted">
        {label}
      </span>
    </div>
  );
}
