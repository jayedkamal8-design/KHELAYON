/**
 * CSV export for organizers (registration management). Pure and testable;
 * the route handler in entries/export/route.ts supplies the rows after its
 * authorization checks. Organizer-only data — phones and emails included —
 * never served to anyone else.
 */
import {
  computePaymentStatus,
  entryName,
  paymentTotals,
  type EntryRow,
  type Payment,
} from "./entryMeta.ts";

const HEADERS = [
  "Reference",
  "Source",
  "Status",
  "Kind",
  "Name",
  "Team",
  "Manager",
  "Manager phone",
  "Player 1",
  "Phone 1",
  "Player 2",
  "Phone 2",
  "Email",
  "Payment status",
  "Net paid",
  "Notes",
  "Rejection reason",
  "Registered at",
] as const;

export function csvCell(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? "" : String(value);
  // Neutralise spreadsheet formula injection, then quote-escape.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function entriesToCsv(
  tournament: {
    entry_fee: number | string | null;
    entry_fee_currency: string;
  },
  entries: EntryRow[],
  paymentsByEntry: Map<string, Payment[]>
): string {
  const lines: string[] = [HEADERS.map(csvCell).join(",")];
  for (const e of entries) {
    const payments = paymentsByEntry.get(e.id) ?? [];
    const payStatus = computePaymentStatus(
      tournament.entry_fee,
      payments,
      e.payment_override
    );
    const { net } = paymentTotals(payments);
    const p1Name =
      e.kind === "team"
        ? ""
        : (e.participant?.full_name ?? "");
    const p1Phone = e.kind === "team" ? "" : (e.participant?.phone ?? "");
    const row = [
      e.reference ?? "",
      e.source,
      e.status,
      e.kind,
      entryName(e),
      e.team?.name ?? "",
      e.team?.manager?.full_name ?? "",
      e.team?.manager?.phone ?? "",
      p1Name,
      p1Phone,
      e.partner?.full_name ?? "",
      e.partner?.phone ?? "",
      e.kind === "team" ? "" : (e.participant?.email ?? ""),
      payStatus,
      net,
      e.notes ?? "",
      e.rejection_reason ?? "",
      e.created_at,
    ];
    lines.push(row.map(csvCell).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}
