import test from "node:test";
import assert from "node:assert/strict";
import { csvCell, entriesToCsv } from "../src/lib/entriesCsv.ts";
import type { EntryRow, Payment } from "../src/lib/entryMeta.ts";

test("csvCell quotes and escapes", () => {
  assert.equal(csvCell("plain"), '"plain"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell(null), '""');
  assert.equal(csvCell(5), '"5"');
});

test("csvCell neutralises spreadsheet formulas", () => {
  assert.equal(csvCell("=SUM(A1)"), '"\'=SUM(A1)"');
  assert.equal(csvCell("+1"), '"\'+1"');
  assert.equal(csvCell("@cmd"), '"\'@cmd"');
});

function row(over: Partial<EntryRow>): EntryRow {
  return {
    id: "e1",
    kind: "individual",
    status: "awaiting_review",
    payment_override: null,
    notes: null,
    created_at: "2026-12-14T10:00:00+06:00",
    source: "online",
    reference: "KH-1A2B3C4D",
    rejection_reason: null,
    team: null,
    participant: {
      id: "p1",
      full_name: "Rahim Uddin",
      phone: "01711223344",
      email: "rahim@example.com",
    },
    partner: null,
    ...over,
  };
}

test("entriesToCsv writes headers and rows", () => {
  const payments = new Map<string, Payment[]>();
  payments.set("e1", [
    {
      id: "pay1",
      entry_id: "e1",
      kind: "payment",
      amount: 500,
      method: "bkash",
      paid_on: "2026-12-14",
      reference: null,
      notes: null,
      created_at: "2026-12-14T11:00:00+06:00",
    },
  ]);
  const csv = entriesToCsv(
    { entry_fee: 500, entry_fee_currency: "BDT" },
    [row({}), row({ id: "e2", reference: null, source: "manual", status: "approved", participant: null, team: { id: "t1", name: "Dhaka Dragons", logo_url: null, manager: { full_name: "Salam Mia", phone: "01811223344" } }, kind: "team" })],
    payments
  );
  const lines = csv.trim().split("\r\n");
  assert.equal(lines.length, 3);
  assert.ok(lines[0].startsWith('"Reference","Source"'));
  assert.ok(lines[1].includes('"KH-1A2B3C4D"'));
  assert.ok(lines[1].includes('"Rahim Uddin"'));
  assert.ok(lines[1].includes('"paid"'));
  assert.ok(lines[2].includes('"Dhaka Dragons"'));
  assert.ok(lines[2].includes('"Salam Mia"'));
  assert.ok(lines[2].includes('"unpaid"'));
});
