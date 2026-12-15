// Excel-style paste entry: parses a block of cells copied from a spreadsheet
// (tab-separated lines) into entry forms. One column of names also works.
// Used by BOTH the browser preview and the server action so they never disagree.

import {
  emptyEntryValues,
  validateEntry,
  type EntryFormValues,
} from "./entryValidation";
import type { EntryRow } from "./entryMeta";

export const MAX_PASTE_ROWS = 200;

export type BulkField = { header: string; key: keyof EntryFormValues };

// Column order per participant type. Extra pasted columns are ignored.
export const BULK_FIELDS: Record<string, BulkField[]> = {
  team: [
    { header: "Team name", key: "teamName" },
    { header: "Manager name (optional)", key: "managerName" },
    { header: "Manager phone (optional)", key: "managerPhone" },
  ],
  individual: [
    { header: "Player name", key: "p1Name" },
    { header: "Phone (optional)", key: "p1Phone" },
  ],
  pair: [
    { header: "Player 1", key: "p1Name" },
    { header: "Player 2", key: "p2Name" },
    { header: "Phone 1 (optional)", key: "p1Phone" },
    { header: "Phone 2 (optional)", key: "p2Phone" },
  ],
};

export const BULK_HELP: Record<string, string> = {
  team: "One team per line: team name, then optional manager name and manager phone.",
  individual: "One player per line: name, then optional phone number.",
  pair: "One pair per line: player 1, player 2, then optional phone numbers.",
};

export type BulkRow = {
  line: number; // 1-based line in the pasted text (blank lines are skipped)
  values: EntryFormValues;
  errors: string[];
};

const norm = (s: string): string => s.trim().replace(/\s+/g, " ").toLowerCase();

// Identity of a pasted row for duplicate checks; null when the name is missing.
export function bulkRowKey(participantType: string, v: EntryFormValues): string | null {
  if (participantType === "team") {
    const n = norm(v.teamName);
    return n ? `team:${n}` : null;
  }
  if (participantType === "pair") {
    const a = norm(v.p1Name);
    const b = norm(v.p2Name);
    return a && b ? `pair:${a} / ${b}` : null;
  }
  const n = norm(v.p1Name);
  return n ? `single:${n}` : null;
}

// The same identity for an entry already in the database.
export function entryBulkKey(e: EntryRow): string | null {
  if (e.kind === "team") {
    const n = e.team?.name ? norm(e.team.name) : "";
    return n ? `team:${n}` : null;
  }
  if (e.kind === "pair") {
    const a = e.participant?.full_name ? norm(e.participant.full_name) : "";
    const b = e.partner?.full_name ? norm(e.partner.full_name) : "";
    return a && b ? `pair:${a} / ${b}` : null;
  }
  const n = e.participant?.full_name ? norm(e.participant.full_name) : "";
  return n ? `single:${n}` : null;
}

export function parseBulkPaste(
  raw: string,
  participantType: string,
  status: string
): BulkRow[] {
  const fields = BULK_FIELDS[participantType] ?? BULK_FIELDS.individual;
  const rows: BulkRow[] = [];
  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "") continue;
    const cells = line.split("\t").map((c) => c.trim());
    const values: EntryFormValues = { ...emptyEntryValues, status };
    fields.forEach((f, idx) => {
      values[f.key] = cells[idx] ?? "";
    });
    const errs = validateEntry(participantType, values);
    rows.push({ line: i + 1, values, errors: Object.values(errs) });
  }
  return rows;
}

// Marks rows that duplicate an existing entry or an earlier row in the paste.
export function markDuplicateRows(
  rows: BulkRow[],
  participantType: string,
  existingKeys: Iterable<string>
): void {
  const existing = new Set(existingKeys);
  const first = new Map<string, number>();
  for (const row of rows) {
    const key = bulkRowKey(participantType, row.values);
    if (key === null) continue;
    if (existing.has(key)) {
      row.errors.push("Already entered in this tournament.");
      continue;
    }
    const at = first.get(key);
    if (at !== undefined) row.errors.push(`Same as line ${at}.`);
    else first.set(key, row.line);
  }
}
