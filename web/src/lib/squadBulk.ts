// Bulk player paste for a team's squad: one player per line, either just a
// name or "name <tab> shirt" (or "name, 10" when typed by hand). Used by both
// the browser preview and the server action so they can never disagree.

export const MAX_SQUAD_PASTE = 300;

export type SquadPasteRow = {
  line: number; // 1-based line in the pasted text (blank lines are skipped)
  name: string;
  shirt: number | null;
  errors: string[];
};

const norm = (s: string): string => s.trim().replace(/\s+/g, " ").toLowerCase();

export function parseSquadPaste(raw: string): SquadPasteRow[] {
  const rows: SquadPasteRow[] = [];
  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "") continue;

    let name = line;
    let shirtRaw: string | null = null;
    if (line.includes("\t")) {
      const cells = line.split("\t");
      name = cells[0] ?? "";
      shirtRaw = (cells[1] ?? "").trim();
    } else {
      // "Rahim, 10" (comma + digits only) — a comma inside a name stays put.
      const m = line.match(/^(.+?),\s*(\d{1,3})\s*$/);
      if (m) {
        name = m[1];
        shirtRaw = m[2];
      }
    }
    name = name.trim();

    const errors: string[] = [];
    if (name.length < 2 || name.length > 120) {
      errors.push("Name must be 2 to 120 characters.");
    }
    let shirt: number | null = null;
    if (shirtRaw !== null && shirtRaw !== "") {
      if (/^\d{1,3}$/.test(shirtRaw)) {
        shirt = Number(shirtRaw);
      } else {
        errors.push("Shirt number must be 0 to 999.");
      }
    }
    rows.push({ line: i + 1, name, shirt, errors });
  }
  return rows;
}

export type ExistingSquadMember = { name: string; shirt: number | null };

// Marks rows that clash with the current squad or with an earlier pasted row.
export function markSquadDuplicates(
  rows: SquadPasteRow[],
  existing: ExistingSquadMember[]
): void {
  const existingNames = new Set(existing.map((e) => norm(e.name)));
  const existingShirts = new Set(
    existing.map((e) => e.shirt).filter((s): s is number => s !== null)
  );
  const firstByName = new Map<string, number>();
  const firstByShirt = new Map<number, number>();

  for (const row of rows) {
    if (row.name === "") continue;
    const n = norm(row.name);
    if (existingNames.has(n)) {
      row.errors.push("Already in the squad.");
    }
    const at = firstByName.get(n);
    if (at !== undefined) row.errors.push(`Same name as line ${at}.`);
    else firstByName.set(n, row.line);

    if (row.shirt !== null) {
      if (existingShirts.has(row.shirt)) {
        row.errors.push(`Shirt ${row.shirt} is already used in this squad.`);
      }
      const st = firstByShirt.get(row.shirt);
      if (st !== undefined) row.errors.push(`Shirt ${row.shirt} used twice (line ${st}).`);
      else firstByShirt.set(row.shirt, row.line);
    }
  }
}
