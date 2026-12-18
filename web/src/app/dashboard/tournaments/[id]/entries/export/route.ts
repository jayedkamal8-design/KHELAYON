import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN } from "@/lib/formState";
import {
  ENTRY_SELECT,
  PAYMENT_COLUMNS,
  type EntryRow,
  type Payment,
} from "@/lib/entryMeta";
import { entriesToCsv } from "@/lib/entriesCsv";

/**
 * Organizer-only CSV export of the registration roster (contact details
 * included). Authorization is enforced server-side on every request.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });

  const t = await getOwnTournament(supabase, id);
  if (!t) return new NextResponse("Not found", { status: 404 });

  const { data, error } = await supabase
    .from("entries")
    .select(ENTRY_SELECT)
    .eq("tournament_id", id)
    .order("created_at", { ascending: false });
  if (error) return new NextResponse("Could not load entries", { status: 500 });
  const entries = (data ?? []) as unknown as EntryRow[];

  const paymentsByEntry = new Map<string, Payment[]>();
  if (entries.length > 0) {
    const { data: pay } = await supabase
      .from("payments")
      .select(PAYMENT_COLUMNS)
      .in(
        "entry_id",
        entries.map((e) => e.id)
      );
    for (const p of (pay ?? []) as unknown as Payment[]) {
      const list = paymentsByEntry.get(p.entry_id) ?? [];
      list.push(p);
      paymentsByEntry.set(p.entry_id, list);
    }
  }

  const csv = entriesToCsv(t, entries, paymentsByEntry);
  const filename = `khelayon-entries-${id.slice(0, 8)}.csv`;
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
