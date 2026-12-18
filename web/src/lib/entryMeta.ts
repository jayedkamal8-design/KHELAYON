export type EntryStatus =
  | "draft"
  | "submitted"
  | "awaiting_review"
  | "awaiting_payment"
  | "approved"
  | "waitlisted"
  | "rejected"
  | "withdrawn"
  | "cancelled";

export const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  submitted: "Submitted",
  awaiting_review: "Awaiting review",
  awaiting_payment: "Awaiting payment",
  approved: "Approved",
  waitlisted: "Waitlisted",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
  cancelled: "Cancelled",
};

// Statuses an organizer can set today (draft and awaiting_review are reserved
// for the public registration form that comes later).
export const ASSIGNABLE_STATUSES: EntryStatus[] = [
  "submitted",
  "awaiting_payment",
  "approved",
  "waitlisted",
  "rejected",
  "withdrawn",
  "cancelled",
];

export const INITIAL_STATUSES: EntryStatus[] = [
  "approved",
  "submitted",
  "awaiting_payment",
  "waitlisted",
];

// Entries in these statuses no longer count as active.
export const INACTIVE_STATUSES: string[] = ["rejected", "withdrawn", "cancelled"];

export function statusChipClass(status: string): string {
  switch (status) {
    case "approved":
      return "bg-turf/15 text-[#14633c]";
    case "submitted":
    case "awaiting_review":
      return "bg-accent text-ink";
    case "awaiting_payment":
      return "bg-brass/20 text-[#6b4a0c]";
    case "waitlisted":
      return "border border-line text-ink-2";
    case "rejected":
      return "bg-danger/15 text-[#9b1c2e]";
    case "withdrawn":
    case "cancelled":
      return "bg-line text-ink-2";
    default:
      return "bg-line text-ink-2";
  }
}

export const PAYMENT_METHODS: { value: string; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "bkash", label: "bKash" },
  { value: "nagad", label: "Nagad" },
  { value: "rocket", label: "Rocket" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "other", label: "Other" },
];

export function methodLabel(value: string): string {
  return PAYMENT_METHODS.find((m) => m.value === value)?.label ?? value;
}

export type Payment = {
  id: string;
  entry_id: string;
  kind: "payment" | "refund";
  amount: number | string;
  method: string;
  paid_on: string;
  reference: string | null;
  notes: string | null;
  created_at: string;
};

export const PAYMENT_COLUMNS =
  "id, entry_id, kind, amount, method, paid_on, reference, notes, created_at";

export type PaymentStatus =
  | "no_fee"
  | "unpaid"
  | "partial"
  | "paid"
  | "waived"
  | "disputed"
  | "refunded";

export const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  no_fee: "No fee",
  unpaid: "Unpaid",
  partial: "Partly paid",
  paid: "Paid",
  waived: "Waived",
  disputed: "Disputed",
  refunded: "Refunded",
};

export function paymentChipClass(status: PaymentStatus): string {
  switch (status) {
    case "paid":
      return "bg-turf/15 text-[#14633c]";
    case "partial":
      return "bg-brass/20 text-[#6b4a0c]";
    case "unpaid":
      return "bg-accent text-ink";
    case "disputed":
      return "bg-danger/15 text-[#9b1c2e]";
    default:
      return "bg-line text-ink-2";
  }
}

const cents = (n: number | string) => Math.round(Number(n) * 100);

export function paymentTotals(payments: Payment[]): {
  paid: number;
  refunded: number;
  net: number;
} {
  let paid = 0;
  let refunded = 0;
  for (const p of payments) {
    if (p.kind === "refund") refunded += cents(p.amount);
    else paid += cents(p.amount);
  }
  return { paid: paid / 100, refunded: refunded / 100, net: (paid - refunded) / 100 };
}

// "Recorded" status: derived from what organizers typed in. It is never
// verified against a bank or wallet.
export function computePaymentStatus(
  fee: number | string | null,
  payments: Payment[],
  override: string | null
): PaymentStatus {
  if (override === "waived") return "waived";
  if (override === "disputed") return "disputed";
  if (fee === null || fee === "" || cents(fee) === 0) return "no_fee";
  const { refunded, net } = paymentTotals(payments);
  if (refunded > 0 && net <= 0) return "refunded";
  if (net <= 0) return "unpaid";
  if (cents(net) < cents(fee)) return "partial";
  return "paid";
}

export function formatMoney(amount: number | string, currency: string): string {
  const n = Number(amount);
  return `${currency} ${n.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export type EntryRow = {
  id: string;
  kind: string;
  status: string;
  payment_override: string | null;
  notes: string | null;
  created_at: string;
  source: string;
  reference: string | null;
  rejection_reason: string | null;
  team: {
    id: string;
    name: string;
    manager: { full_name: string; phone: string | null } | null;
    logo_url: string | null;
  } | null;
  participant: {
    id: string;
    full_name: string;
    phone: string | null;
    email: string | null;
  } | null;
  partner: { id: string; full_name: string; phone: string | null } | null;
};

export const ENTRY_SELECT =
  "id, kind, status, payment_override, notes, created_at, source, reference, rejection_reason, team:teams(id, name, logo_url, manager:participants(full_name, phone)), participant:participants!entries_participant_id_fkey(id, full_name, phone, email), partner:participants!entries_partner_id_fkey(id, full_name, phone)";

export const SOURCE_LABELS: Record<string, string> = {
  online: "Online",
  manual: "Manual",
  paste: "Excel paste",
};

export function entryName(e: EntryRow): string {
  if (e.kind === "team") return e.team?.name ?? "Unnamed team";
  if (e.kind === "pair")
    return `${e.participant?.full_name ?? "?"} / ${e.partner?.full_name ?? "?"}`;
  return e.participant?.full_name ?? "Unnamed player";
}
