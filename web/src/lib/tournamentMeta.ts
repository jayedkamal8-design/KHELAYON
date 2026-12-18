export type Sport = "football" | "cricket" | "badminton";
export type Format = "single_elimination" | "round_robin" | "groups";
export type ParticipantType = "team" | "individual" | "pair";

export type SportInfo = {
  value: Sport;
  label: string;
  blurb: string;
  dot: string;
  participantTypes: ParticipantType[];
};

export const SPORTS: SportInfo[] = [
  {
    value: "football",
    label: "Football",
    blurb: "Teams, squads and lineups",
    dot: "bg-turf",
    participantTypes: ["team"],
  },
  {
    value: "cricket",
    label: "Cricket",
    blurb: "Teams, innings and overs",
    dot: "bg-brass",
    participantTypes: ["team"],
  },
  {
    value: "badminton",
    label: "Badminton",
    blurb: "Singles and doubles",
    dot: "bg-court",
    participantTypes: ["individual", "pair"],
  },
];

export type FormatInfo = { value: Format; label: string; blurb: string };

export const FORMATS: FormatInfo[] = [
  {
    value: "single_elimination",
    label: "Single elimination",
    blurb: "Lose once and you are out. The fastest way to find a winner.",
  },
  {
    value: "round_robin",
    label: "Round robin",
    blurb: "Everyone plays everyone. The fairest league table.",
  },
  {
    value: "groups",
    label: "Group stage",
    blurb: "Groups play each other, then the top teams go into a knockout.",
  },
];

export const PARTICIPANT_LABELS: Record<
  ParticipantType,
  { label: string; blurb: string }
> = {
  team: { label: "Teams", blurb: "Registered teams with their players" },
  individual: { label: "Individual players", blurb: "Singles entries" },
  pair: { label: "Pairs", blurb: "Doubles or mixed doubles entries" },
};

export function sportInfo(value: string): SportInfo | undefined {
  return SPORTS.find((s) => s.value === value);
}

export function formatInfo(value: string): FormatInfo | undefined {
  return FORMATS.find((f) => f.value === value);
}

export function participantLabel(value: string): string {
  return PARTICIPANT_LABELS[value as ParticipantType]?.label ?? value;
}

export function chipStatus(status: string): "draft" | "published" {
  return status === "published" ? "published" : "draft";
}

export function formatDate(date: string | null): string {
  if (!date) return "Not set";
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "Not set";
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatFee(
  amount: number | string | null,
  currency: string
): string {
  if (amount === null || amount === "") return "Not set";
  const n = Number(amount);
  if (Number.isNaN(n)) return "Not set";
  if (n === 0) return "Free";
  const symbols: Record<string, string> = {
    BDT: "৳",
    USD: "$",
    EUR: "€",
    GBP: "£",
    INR: "₹",
  };
  const prefix = symbols[currency] ?? currency;
  return `${prefix}${n.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export type Tournament = {
  id: string;
  organization_id: string;
  name: string;
  slug: string;
  sport: string;
  status: string;
  description: string | null;
  format: string;
  participant_type: string;
  start_date: string | null;
  end_date: string | null;
  registration_deadline: string | null;
  registration_opens_at: string | null;
  max_entries: number | null;
  entry_fee: number | string | null;
  entry_fee_currency: string;
  entry_fee_notes: string | null;
  payment_methods:
    | { method: string; number: string; account_type?: string | null; instructions?: string | null }[]
    | null;
  payment_required_before_approval: boolean;
  venue_notes: string | null;
  match_minutes: number;
  extra_time_minutes: number;
  players_per_side: number;
  group_count: number | null;
  qualify_per_group: number | null;
  custom_groups: Record<string, string> | null;
  banner_url: string | null;
  banner_thumb_url: string | null;
  banner_config: Record<string, unknown> | null;
  logo_url: string | null;
  created_at: string;
};

export const TOURNAMENT_COLUMNS =
  "id, organization_id, name, slug, sport, status, description, format, participant_type, start_date, end_date, registration_deadline, registration_opens_at, max_entries, entry_fee, entry_fee_currency, entry_fee_notes, payment_methods, payment_required_before_approval, venue_notes, match_minutes, extra_time_minutes, players_per_side, group_count, qualify_per_group, custom_groups, banner_url, banner_thumb_url, banner_config, logo_url, created_at";
