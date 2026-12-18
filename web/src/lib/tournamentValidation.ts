import { FORMATS, sportInfo, type ParticipantType } from "./tournamentMeta.ts";
import { PAYMENT_METHODS } from "./entryMeta.ts";

/** One organizer-configured payment method (stored on tournaments.payment_methods). */
export type TournamentPaymentMethod = {
  method: string;
  number: string;
  account_type: string;
  instructions: string;
};

export const ACCOUNT_TYPES = [
  { value: "", label: "—" },
  { value: "personal", label: "Personal" },
  { value: "merchant", label: "Merchant" },
  { value: "agent", label: "Agent" },
] as const;

export const CURRENCIES = ["BDT", "USD", "EUR", "GBP", "INR"] as const;

export const MAX_PAYMENT_METHODS = 5;

export function parsePaymentMethods(raw: string): TournamentPaymentMethod[] {
  if (!raw.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((m): m is Record<string, unknown> => !!m && typeof m === "object")
      .map((m) => ({
        method: String(m.method ?? ""),
        number: String(m.number ?? "").slice(0, 100),
        account_type: String(m.account_type ?? "").slice(0, 20),
        instructions: String(m.instructions ?? "").slice(0, 500),
      }));
  } catch {
    return [];
  }
}

/**
 * Validates the payment-methods JSON. Rows that are completely empty are
 * ignored; partial rows produce a clear message. Returns undefined when OK.
 */
export function validatePaymentMethods(raw: string): string | undefined {
  if (!raw.trim()) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return "The payment methods could not be read.";
  }
  if (!Array.isArray(parsed)) return "The payment methods could not be read.";
  const rows = parsePaymentMethods(raw).filter(
    (m) => m.method !== "" || m.number.trim() !== "" || m.instructions.trim() !== ""
  );
  if (rows.length > MAX_PAYMENT_METHODS) {
    return `Configure at most ${MAX_PAYMENT_METHODS} payment methods.`;
  }
  for (const m of rows) {
    if (!PAYMENT_METHODS.some((x) => x.value === m.method)) return "Choose a payment method.";
    if (m.number.trim().length < 2) return "Enter the recipient or account number.";
    if (m.number.trim().length > 100) return "Keep account numbers under 100 characters.";
    if (m.account_type !== "" && !ACCOUNT_TYPES.some((a) => a.value === m.account_type)) {
      return "Choose a valid account type.";
    }
  }
  return undefined;
}

export type FormValues = {
  name: string;
  sport: string;
  description: string;
  format: string;
  participantType: string;
  startDate: string;
  endDate: string;
  registrationDeadline: string;
  registrationOpensAt: string;
  maxEntries: string;
  entryFee: string;
  entryFeeCurrency: string;
  entryFeeNotes: string;
  venueNotes: string;
  paymentRequired: string;
  paymentBeforeApproval: string;
  paymentMethods: string;
};

export type FieldErrors = Partial<Record<keyof FormValues, string>>;

export type CreateState = { errors: FieldErrors; message: string };

export const emptyValues: FormValues = {
  name: "",
  sport: "",
  description: "",
  format: "",
  participantType: "",
  startDate: "",
  endDate: "",
  registrationDeadline: "",
  registrationOpensAt: "",
  maxEntries: "",
  entryFee: "",
  entryFeeCurrency: "BDT",
  entryFeeNotes: "",
  venueNotes: "",
  paymentRequired: "free",
  paymentBeforeApproval: "",
  paymentMethods: "",
};

// Which step of the creation form each field lives on.
export const FIELD_STEP: Record<keyof FormValues, 1 | 2> = {
  name: 1,
  sport: 1,
  description: 1,
  format: 2,
  participantType: 2,
  startDate: 2,
  endDate: 2,
  registrationDeadline: 2,
  registrationOpensAt: 2,
  maxEntries: 2,
  entryFee: 2,
  entryFeeCurrency: 2,
  entryFeeNotes: 2,
  venueNotes: 2,
  paymentRequired: 2,
  paymentBeforeApproval: 2,
  paymentMethods: 2,
};

function validDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// Runs in the browser (for quick feedback) AND on the server (for safety).
export function validate(v: FormValues, step: 1 | 2 | "all" = "all"): FieldErrors {
  const e: FieldErrors = {};
  const want = (s: 1 | 2) => step === "all" || step === s;

  if (want(1)) {
    const name = v.name.trim();
    if (name.length < 2) e.name = "Enter a name of at least 2 characters.";
    else if (name.length > 160) e.name = "Keep the name under 160 characters.";
    if (!sportInfo(v.sport)) e.sport = "Choose a sport.";
    if (v.description.length > 2000)
      e.description = "Keep the description under 2000 characters.";
  }

  if (want(2)) {
    if (!FORMATS.some((f) => f.value === v.format))
      e.format = "Choose a competition format.";

    const info = sportInfo(v.sport);
    if (
      info &&
      !info.participantTypes.includes(v.participantType as ParticipantType)
    )
      e.participantType = "Choose who will enter.";

    const start = v.startDate.trim();
    const end = v.endDate.trim();
    const deadline = v.registrationDeadline.trim();

    if (start && !validDate(start)) e.startDate = "Enter a valid date.";
    if (end && !validDate(end)) e.endDate = "Enter a valid date.";
    if (deadline && !validDate(deadline))
      e.registrationDeadline = "Enter a valid date.";

    if (!e.startDate && !e.endDate && start && end && end < start)
      e.endDate = "The end date cannot be before the start date.";
    if (!e.startDate && !e.registrationDeadline && start && deadline && deadline > start)
      e.registrationDeadline =
        "Registration must close on or before the start date.";

    const opensAt = v.registrationOpensAt.trim();
    if (opensAt && !validDate(opensAt))
      e.registrationOpensAt = "Enter a valid date.";
    if (
      opensAt &&
      deadline &&
      !e.registrationOpensAt &&
      !e.registrationDeadline &&
      opensAt > deadline
    )
      e.registrationOpensAt = "Registration cannot open after the deadline.";

    const maxEntries = v.maxEntries.trim();
    if (maxEntries && !/^\d{1,6}$/.test(maxEntries))
      e.maxEntries = "Enter a whole number of spots (1 or more), or leave empty for unlimited.";

    const paid = v.paymentRequired === "paid";
    const fee = v.entryFee.trim();
    if (paid && !fee) e.entryFee = "Enter the registration fee, or choose Free.";
    if (fee && !/^\d{1,8}(\.\d{1,2})?$/.test(fee))
      e.entryFee = "Enter a valid amount, for example 500 or 250.50.";
    if (fee && Number(fee) <= 0 && paid)
      e.entryFee = "Enter a fee above 0, or choose Free.";
    if (v.entryFeeCurrency && !(CURRENCIES as readonly string[]).includes(v.entryFeeCurrency))
      e.entryFeeCurrency = "Choose a currency.";
    const pmError = validatePaymentMethods(v.paymentMethods);
    if (pmError) e.paymentMethods = pmError;
    if (v.paymentBeforeApproval !== "" && v.paymentBeforeApproval !== "1")
      e.paymentBeforeApproval = "Invalid value.";
    if (v.entryFeeNotes.length > 500)
      e.entryFeeNotes = "Keep fee notes under 500 characters.";
    if (v.venueNotes.length > 500)
      e.venueNotes = "Keep venue notes under 500 characters.";
  }

  return e;
}

export function slugify(name: string): string {
  const s = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return s || "tournament";
}
