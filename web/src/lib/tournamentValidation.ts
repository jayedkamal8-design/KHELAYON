import { FORMATS, sportInfo, type ParticipantType } from "./tournamentMeta";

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
  entryFeeNotes: string;
  venueNotes: string;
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
  entryFeeNotes: "",
  venueNotes: "",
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
  entryFeeNotes: 2,
  venueNotes: 2,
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

    const fee = v.entryFee.trim();
    if (fee && !/^\d{1,8}(\.\d{1,2})?$/.test(fee))
      e.entryFee = "Enter a valid amount, for example 500 or 250.50.";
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
