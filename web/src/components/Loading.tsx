// Sporty page-loading indicator: a football rolling across a pitch strip.
function Ball() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#111828" />
      <path d="M12 6.2l3.7 2.7-1.4 4.4h-4.6L8.3 8.9z" fill="#b7f027" />
      <path d="M12 1.5l2.2 3.3-2.2 1.4-2.2-1.4z" fill="#b7f027" />
      <path d="M3.2 8.6l3.9.9.9 3.1-2.9 2.2-2.6-2.4z" fill="#b7f027" />
      <path d="M20.8 8.6l.7 3.8-2.6 2.4-2.9-2.2.9-3.1z" fill="#b7f027" />
      <path d="M8.4 19.8l2.9-2.2h3.4l2.9 2.2-2.3 2.7h-4.6z" fill="#b7f027" />
    </svg>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div
      className="flex items-center gap-4 py-8"
      role="status"
      aria-live="polite"
    >
      <div className="relative h-9 w-40 overflow-hidden rounded-full border border-line bg-turf/10">
        {/* halfway line */}
        <span className="absolute inset-y-1 left-1/2 border-l border-dashed border-turf/50" />
        <span className="kh-roll-ball absolute top-1/2 -mt-3 left-0">
          <Ball />
        </span>
      </div>
      <span className="text-xs font-semibold uppercase tracking-widest text-muted">
        {label}
        <span className="kh-dots" aria-hidden="true">
          .
        </span>
      </span>
    </div>
  );
}
