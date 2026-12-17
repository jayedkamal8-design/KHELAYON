"use client";

import { useActionState, useMemo, useState } from "react";
import { Button } from "@/components/Button";
import { textareaClass, selectClass } from "@/components/dashboard/FormField";
import { INITIAL_STATUSES, STATUS_LABELS } from "@/lib/entryMeta";
import {
  BULK_FIELDS,
  BULK_HELP,
  MAX_PASTE_ROWS,
  markDuplicateRows,
  parseBulkPaste,
} from "@/lib/bulkEntry";
import { bulkAddEntries, type BulkState } from "./actions";

const initialState: BulkState = { ok: false, message: "" };

const PLACEHOLDERS: Record<string, string> = {
  team: "Dhaka Hawks\tRahim\t01712345678\nChattogram FC\tKarim\t01812345678",
  individual: "Nadia Rahman\t01712345678\nSara Islam\t01812345678",
  pair: "Nadia Rahman\tSara Islam\t01712345678\t01812345678",
};

export function BulkPasteForm({
  tournamentId,
  participantType,
  existingKeys,
}: {
  tournamentId: string;
  participantType: string;
  existingKeys: string[];
}) {
  const [state, action, pending] = useActionState(bulkAddEntries, initialState);
  const [paste, setPaste] = useState("");
  const [status, setStatus] = useState("approved");

  const fields = BULK_FIELDS[participantType] ?? BULK_FIELDS.individual;
  const rows = useMemo(() => {
    const parsed = parseBulkPaste(paste, participantType, status);
    markDuplicateRows(parsed, participantType, existingKeys);
    return parsed;
  }, [paste, participantType, status, existingKeys]);

  const hasErrors = rows.some((r) => r.errors.length > 0);
  const tooMany = rows.length > MAX_PASTE_ROWS;
  const canSubmit = rows.length > 0 && !hasErrors && !tooMany;

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="tournamentId" value={tournamentId} readOnly />

      <div className="border border-line bg-surface p-4 text-sm">
        <p className="font-semibold">How to paste</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">
          <li>
            In Excel or Google Sheets, select the cells and copy them, then paste
            into the box below — columns arrive separated by tabs automatically.
          </li>
          <li>{BULK_HELP[participantType] ?? BULK_HELP.individual}</li>
          <li>One column of names also works. Extra columns are ignored.</li>
          <li>Nothing is saved until you press the button, and every row is checked first.</li>
        </ul>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Status for the new entries
          <select
            name="status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className={`${selectClass} mt-1.5`}
          >
            {INITIAL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s] ?? s}
              </option>
            ))}
          </select>
        </label>
        <p className="self-end text-xs text-muted">
          Limit: {MAX_PASTE_ROWS} rows per paste.
        </p>
      </div>

      <label className="block text-sm font-semibold">
        Paste your rows
        <textarea
          name="paste"
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          rows={10}
          spellCheck={false}
          placeholder={PLACEHOLDERS[participantType] ?? PLACEHOLDERS.individual}
          className={`${textareaClass} mt-1.5 font-mono text-sm`}
        />
      </label>

      {paste.trim() !== "" && (
        <div>
          <p
            className={`text-sm font-semibold ${
              tooMany || hasErrors ? "text-danger" : "text-success"
            }`}
          >
            {rows.length} row{rows.length === 1 ? "" : "s"} found
            {tooMany ? ` — over the ${MAX_PASTE_ROWS} row limit` : ""}
            {hasErrors && !tooMany ? " — some rows need fixing" : ""}
            {!hasErrors && !tooMany && rows.length > 0 ? " — all rows look good" : ""}
          </p>
          {rows.length > 0 && (
            <div className="mt-3 overflow-x-auto border border-line">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line bg-canvas text-left text-xs uppercase tracking-wide text-muted">
                    <th className="px-3 py-2">Line</th>
                    {fields.map((f) => (
                      <th key={f.key} className="px-3 py-2">
                        {f.header}
                      </th>
                    ))}
                    <th className="px-3 py-2">Check</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.line}
                      className={`border-b border-line last:border-b-0 ${
                        r.errors.length > 0 ? "bg-danger/5" : ""
                      }`}
                    >
                      <td className="px-3 py-2 tabular-nums text-muted">{r.line}</td>
                      {fields.map((f) => (
                        <td key={f.key} className="px-3 py-2">
                          {r.values[f.key] || <span className="text-muted">—</span>}
                        </td>
                      ))}
                      <td className="px-3 py-2">
                        {r.errors.length === 0 ? (
                          <span className="text-success">OK</span>
                        ) : (
                          <span className="text-danger">{r.errors.join(" ")}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="accent" disabled={pending || !canSubmit}>
          {pending
            ? "Adding..."
            : `Add ${rows.length} entr${rows.length === 1 ? "y" : "ies"}`}
        </Button>
        {rows.length > 0 && !canSubmit && !pending && (
          <p className="text-xs text-muted">Fix the rows marked above first.</p>
        )}
      </div>

      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`text-sm font-semibold ${state.ok ? "text-success" : "text-danger"}`}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
