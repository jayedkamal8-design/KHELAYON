import {
  PAYMENT_LABELS,
  STATUS_LABELS,
  paymentChipClass,
  statusChipClass,
  type PaymentStatus,
} from "@/lib/entryMeta";

const base =
  "inline-flex items-center rounded-sm px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider";

export function EntryStatusChip({ status }: { status: string }) {
  return (
    <span className={`${base} ${statusChipClass(status)}`}>
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function PaymentChip({ status }: { status: PaymentStatus }) {
  return (
    <span className={`${base} ${paymentChipClass(status)}`}>
      {PAYMENT_LABELS[status]}
    </span>
  );
}
