import { INITIAL_STATUSES, PAYMENT_METHODS } from "./entryMeta";

export type EntryFormValues = {
  status: string;
  notes: string;
  teamName: string;
  managerName: string;
  managerPhone: string;
  p1Name: string;
  p1Phone: string;
  p2Name: string;
  p2Phone: string;
};

export type EntryFieldErrors = Partial<Record<keyof EntryFormValues, string>>;
export type EntryFormState = { errors: EntryFieldErrors; message: string };

export const emptyEntryValues: EntryFormValues = {
  status: "approved",
  notes: "",
  teamName: "",
  managerName: "",
  managerPhone: "",
  p1Name: "",
  p1Phone: "",
  p2Name: "",
  p2Phone: "",
};

const PHONE = /^[0-9+()\-\s]{5,30}$/;

function checkName(value: string, label: string): string | undefined {
  const v = value.trim();
  if (v.length < 2) return `Enter ${label} (at least 2 characters).`;
  if (v.length > 120) return `Keep ${label} under 120 characters.`;
  return undefined;
}

function checkPhone(value: string): string | undefined {
  const v = value.trim();
  if (v && !PHONE.test(v)) return "Enter a valid phone number.";
  return undefined;
}

// Runs in the browser (quick feedback) and on the server (safety).
export function validateEntry(
  participantType: string,
  v: EntryFormValues
): EntryFieldErrors {
  const e: EntryFieldErrors = {};

  if (!INITIAL_STATUSES.includes(v.status as (typeof INITIAL_STATUSES)[number]))
    e.status = "Choose a status.";
  if (v.notes.length > 500) e.notes = "Keep notes under 500 characters.";

  if (participantType === "team") {
    const n = checkName(v.teamName, "the team name");
    if (n) e.teamName = n;
    if (v.managerName.trim()) {
      const m = checkName(v.managerName, "the manager name");
      if (m) e.managerName = m;
    }
    const p = checkPhone(v.managerPhone);
    if (p) e.managerPhone = p;
  } else {
    const n1 = checkName(v.p1Name, participantType === "pair" ? "player 1" : "the player name");
    if (n1) e.p1Name = n1;
    const ph1 = checkPhone(v.p1Phone);
    if (ph1) e.p1Phone = ph1;
    if (participantType === "pair") {
      const n2 = checkName(v.p2Name, "player 2");
      if (n2) e.p2Name = n2;
      const ph2 = checkPhone(v.p2Phone);
      if (ph2) e.p2Phone = ph2;
      if (
        !e.p1Name &&
        !e.p2Name &&
        v.p1Name.trim().toLowerCase() === v.p2Name.trim().toLowerCase()
      )
        e.p2Name = "A pair needs two different players.";
    }
  }
  return e;
}

export type PaymentFormValues = {
  kind: string;
  amount: string;
  method: string;
  paidOn: string;
  reference: string;
  notes: string;
};

export type PaymentFieldErrors = Partial<Record<keyof PaymentFormValues, string>>;
export type PaymentFormState = {
  ok: boolean;
  message: string;
  errors: PaymentFieldErrors;
};

function validDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function validatePayment(v: PaymentFormValues): PaymentFieldErrors {
  const e: PaymentFieldErrors = {};
  if (v.kind !== "payment" && v.kind !== "refund") e.kind = "Choose payment or refund.";
  const amount = v.amount.trim();
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0)
    e.amount = "Enter an amount above 0, for example 500 or 250.50.";
  if (!PAYMENT_METHODS.some((m) => m.value === v.method)) e.method = "Choose a method.";
  if (!validDate(v.paidOn.trim())) e.paidOn = "Enter the date of the payment.";
  const ref = v.reference.trim();
  if (ref.length > 100) e.reference = "Keep the reference under 100 characters.";
  else if (/^\d{12,}$/.test(ref.replace(/[\s-]/g, "")))
    e.reference =
      "That looks like an account or card number. Enter only a transaction reference.";
  if (v.notes.length > 300) e.notes = "Keep notes under 300 characters.";
  return e;
}
