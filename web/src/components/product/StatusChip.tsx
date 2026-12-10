export type Status =
  | "draft"
  | "scheduled"
  | "published"
  | "live"
  | "completed";

const styles: Record<Status, string> = {
  draft: "bg-line text-ink-2",
  scheduled: "border border-line text-ink-2",
  published: "bg-turf/15 text-[#14633c]",
  live: "bg-accent text-ink",
  completed: "bg-ink text-white",
};

const labels: Record<Status, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  published: "Published",
  live: "Live",
  completed: "Completed",
};

export function StatusChip({ status }: { status: Status }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${styles[status]}`}
    >
      {status === "live" && (
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-ink" />
      )}
      {labels[status]}
    </span>
  );
}
