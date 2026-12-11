import Link from "next/link";
import { StatusChip } from "@/components/product/StatusChip";
import {
  chipStatus,
  formatDate,
  formatInfo,
  sportInfo,
  type Tournament,
} from "@/lib/tournamentMeta";

export function TournamentRow({ t }: { t: Tournament }) {
  const sport = sportInfo(t.sport);
  return (
    <li className="border-b border-line">
      <Link
        href={`/dashboard/tournaments/${t.id}`}
        className="grid gap-1 py-3 hover:bg-surface sm:grid-cols-[1fr_13rem_8rem_6rem] sm:items-center sm:gap-4 sm:px-2"
      >
        <span className="flex items-center gap-2.5 font-medium">
          <span
            aria-hidden
            className={`h-2.5 w-2.5 shrink-0 ${sport?.dot ?? "bg-muted"}`}
          />
          <span className="truncate">{t.name}</span>
        </span>
        <span className="text-sm text-muted">
          {sport?.label ?? t.sport} · {formatInfo(t.format)?.label ?? t.format}
        </span>
        <span className="text-sm text-muted">
          {t.start_date ? formatDate(t.start_date) : "No date set"}
        </span>
        <span>
          <StatusChip status={chipStatus(t.status)} />
        </span>
      </Link>
    </li>
  );
}
