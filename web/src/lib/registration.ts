/**
 * Public online registration — shared, server-safe logic.
 *
 * The five registration states drive the public page, the register form and
 * the organizer dashboard. Everything here is pure so the same rules run in
 * the browser (quick feedback), on the server (real enforcement) and are
 * mirrored inside the register_online() database function (final authority).
 */

export type RegistrationState =
  | "not_yet_open"
  | "open"
  | "closing_soon"
  | "closed"
  | "full";

// "Closing Soon" shows when the deadline is within this many days (including
// the deadline day itself).
export const CLOSING_SOON_DAYS = 3;

export type RegistrationWindow = {
  /** Today as YYYY-MM-DD (site-local date). */
  today: string;
  /** Current moment as an ISO timestamp. */
  nowIso: string;
  /** Registration deadline as YYYY-MM-DD, or null for none. */
  deadline: string | null;
  /** Registration opens at (ISO timestamp), or null for "already open". */
  opensAt: string | null;
  /** Capacity, or null for unlimited. */
  maxEntries: number | null;
  /** Entries that consume a slot (not rejected/withdrawn/cancelled/waitlisted). */
  registered: number;
};

function daysBetween(fromYmd: string, toYmd: string): number {
  const a = Date.parse(`${fromYmd}T00:00:00Z`);
  const b = Date.parse(`${toYmd}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

export function computeRegistrationState(w: RegistrationWindow): RegistrationState {
  if (w.deadline && w.deadline < w.today) return "closed";
  if (w.opensAt && w.opensAt > w.nowIso) return "not_yet_open";
  if (w.maxEntries !== null && w.registered >= w.maxEntries) return "full";
  if (w.deadline && daysBetween(w.today, w.deadline) <= CLOSING_SOON_DAYS)
    return "closing_soon";
  return "open";
}

export const REGISTRATION_LABELS: Record<RegistrationState, string> = {
  open: "Registration Open",
  closing_soon: "Closing Soon",
  closed: "Registration Closed",
  full: "Tournament Full",
  not_yet_open: "Registration Not Yet Available",
};

/** What the primary CTA does in each state: register, waitlist, or nothing. */
export function registrationAction(
  state: RegistrationState
): "register" | "waitlist" | null {
  if (state === "open" || state === "closing_soon") return "register";
  if (state === "full") return "waitlist";
  return null;
}

export function stateChipClass(state: RegistrationState): string {
  switch (state) {
    case "open":
      return "bg-turf/15 text-[#14633c]";
    case "closing_soon":
      return "bg-brass/20 text-[#6b4a0c]";
    case "full":
      return "bg-accent text-ink";
    case "closed":
      return "bg-danger/15 text-[#9b1c2e]";
    default:
      return "bg-line text-ink-2";
  }
}

// ---------------------------------------------------------------------------
// Form validation (mirrored inside the register_online() database function)
// ---------------------------------------------------------------------------

export type TeamMemberInput = { name: string; shirt: string };

/** Registration-form roster cap (the database accepts up to 50). */
export const MAX_TEAM_MEMBERS = 30;

export type RegistrationValues = {
  teamName: string;
  managerName: string;
  managerPhone: string;
  p1Name: string;
  p1Phone: string;
  p2Name: string;
  p2Phone: string;
  members: TeamMemberInput[];
  teamLogo: string;
};

export type RegistrationErrors = Partial<Record<keyof RegistrationValues, string>>;

export const emptyRegistrationValues: RegistrationValues = {
  teamName: "",
  managerName: "",
  managerPhone: "",
  p1Name: "",
  p1Phone: "",
  p2Name: "",
  p2Phone: "",
  members: [],
  teamLogo: "",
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
  if (!PHONE.test(v)) return "Enter a valid phone number.";
  return undefined;
}

function checkOptionalPhone(value: string): string | undefined {
  const v = value.trim();
  if (v && !PHONE.test(v)) return "Enter a valid phone number.";
  return undefined;
}

/**
 * Team roster rules (mirror the squad rules and register_online): each player
 * needs a name of 2-120 characters; the shirt number is optional and must be a
 * whole number from 0-999; no shirt number may repeat. Returns an error
 * message, or undefined when the roster is valid.
 */
export function validateMembers(members: TeamMemberInput[]): string | undefined {
  if (members.length > MAX_TEAM_MEMBERS) {
    return `A registration can add at most ${MAX_TEAM_MEMBERS} players.`;
  }
  const shirts = new Set<string>();
  for (const m of members) {
    const name = m.name.trim();
    if (name.length < 2 || name.length > 120) {
      return "Every player needs a name (2-120 characters).";
    }
    const shirt = m.shirt.trim();
    if (shirt !== "") {
      if (!/^\d{1,3}$/.test(shirt)) {
        return "Shirt numbers must be whole numbers from 0 to 999.";
      }
      if (shirts.has(shirt)) {
        return `Two players cannot share shirt number ${shirt}.`;
      }
      shirts.add(shirt);
    }
  }
  return undefined;
}

/**
 * Collect only what the tournament needs: an individual entry asks for the
 * player, a pair for both players, a team for the team and its captain.
 * Contact phones are required so organizers can actually reach people.
 */
export function validateRegistration(
  participantType: string,
  v: RegistrationValues
): RegistrationErrors {
  const e: RegistrationErrors = {};

  if (participantType === "team") {
    const n = checkName(v.teamName, "the team name");
    if (n) e.teamName = n;
    const m = checkName(v.managerName, "the captain's name");
    if (m) e.managerName = m;
    const mp = checkPhone(v.managerPhone);
    if (mp) e.managerPhone = mp;
    const p1 = checkOptionalPhone(v.p1Phone);
    if (p1) e.p1Phone = p1;
    const mem = validateMembers(v.members);
    if (mem) e.members = mem;
  } else if (participantType === "pair") {
    const n1 = checkName(v.p1Name, "the first player's name");
    if (n1) e.p1Name = n1;
    const ph1 = checkPhone(v.p1Phone);
    if (ph1) e.p1Phone = ph1;
    const n2 = checkName(v.p2Name, "the second player's name");
    if (n2) e.p2Name = n2;
    const ph2 = checkPhone(v.p2Phone);
    if (ph2) e.p2Phone = ph2;
  } else {
    // individual
    const n1 = checkName(v.p1Name, "the player's name");
    if (n1) e.p1Name = n1;
    const ph1 = checkPhone(v.p1Phone);
    if (ph1) e.p1Phone = ph1;
  }

  return e;
}
