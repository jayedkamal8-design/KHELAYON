import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN } from "@/lib/formState";
import { Button, ButtonLink } from "@/components/Button";
import { TeamLogo } from "@/components/TeamLogo";
import { inputClass, selectClass } from "@/components/dashboard/FormField";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { EntryStatusChip, PaymentChip } from "@/components/dashboard/EntryChips";
import {
  ENTRY_SELECT,
  INACTIVE_STATUSES,
  PAYMENT_COLUMNS,
  SOURCE_LABELS,
  STATUS_LABELS,
  computePaymentStatus,
  entryName,
  formatMoney,
  paymentTotals,
  type EntryRow,
  type Payment,
} from "@/lib/entryMeta";
import { formatDate, participantLabel } from "@/lib/tournamentMeta";
import { ListSkeleton } from "@/components/Skeleton";
import {
  Pagination,
  parsePagination,
} from "@/components/dashboard/Pagination";
import { supabaseLoadError } from "@/lib/logSupabaseError";

async function EntryList({
  params,
  page,
  pageSize,
  q,
  statusFilter,
  sourceFilter,
}: {
  params: Promise<{ id: string }>;
  page: number;
  pageSize: number;
  q: string;
  statusFilter: string;
  sourceFilter: string;
}) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const supabase = await createClient();
  const t = await getOwnTournament(supabase, id);
  if (!t) notFound();

  const { data, error } = await supabase
    .from("entries")
    .select(ENTRY_SELECT)
    .eq("tournament_id", id)
    .order("created_at", { ascending: false });
  if (error) throw supabaseLoadError("dashboard.entries.notloadentries", error, "Could not load entries");
  const entries = (data ?? []) as unknown as EntryRow[];

  let payments: Payment[] = [];
  if (entries.length > 0) {
    const { data: pay, error: payError } = await supabase
      .from("payments")
      .select(PAYMENT_COLUMNS)
      .in(
        "entry_id",
        entries.map((e) => e.id)
      );
    if (payError) throw supabaseLoadError("dashboard.entries.otloadpayments", payError, "Could not load payments");
    payments = (pay ?? []) as unknown as Payment[];
  }

  const paymentsByEntry = new Map<string, Payment[]>();
  for (const p of payments) {
    const list = paymentsByEntry.get(p.entry_id) ?? [];
    list.push(p);
    paymentsByEntry.set(p.entry_id, list);
  }

  const statusCounts = new Map<string, number>();
  for (const e of entries)
    statusCounts.set(e.status, (statusCounts.get(e.status) ?? 0) + 1);

  const active = entries.filter((e) => !INACTIVE_STATUSES.includes(e.status));
  const payStatuses = active.map((e) =>
    computePaymentStatus(t.entry_fee, paymentsByEntry.get(e.id) ?? [], e.payment_override)
  );
  const countPay = (s: string) => payStatuses.filter((x) => x === s).length;
  const recordedNet = entries.reduce(
    (sum, e) => sum + paymentTotals(paymentsByEntry.get(e.id) ?? []).net,
    0
  );

  // Search and filter (organizer tool): matches are shown in one list —
  // filters are for finding an entry, pagination serves the full roster.
  const needle = q.trim().toLowerCase();
  const filtered = entries.filter((e) => {
    if (statusFilter && e.status !== statusFilter) return false;
    if (sourceFilter && e.source !== sourceFilter) return false;
    if (!needle) return true;
    const hay = [
      entryName(e),
      e.team?.manager?.full_name ?? "",
      e.team?.manager?.phone ?? "",
      e.participant?.full_name ?? "",
      e.participant?.phone ?? "",
      e.partner?.full_name ?? "",
      e.reference ?? "",
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(needle);
  });
  const filtersActive = needle !== "" || statusFilter !== "" || sourceFilter !== "";

  // The summary above covers ALL entries; the list below shows one page.
  const listSource = filtersActive ? filtered : entries;
  const pages = filtersActive ? 1 : Math.max(1, Math.ceil(entries.length / pageSize));
  const current = filtersActive ? 1 : Math.min(page, pages);
  const start = (current - 1) * pageSize;
  const pageEntries = filtersActive
    ? listSource.slice(0, 200)
    : listSource.slice(start, start + pageSize);

  return (
    <div className="space-y-10">
      <header>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-muted">
              {participantLabel(t.participant_type)} · Registration closes{" "}
              {formatDate(t.registration_deadline)}
            </p>
            <h1 className="font-display text-4xl font-black uppercase tracking-tight sm:text-5xl">
              Registrations
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={`/dashboard/tournaments/${t.id}/entries/new`} variant="accent">
              Add entry
            </ButtonLink>
            <ButtonLink href={`/dashboard/tournaments/${t.id}/entries/paste`} variant="secondary">
              Paste from Excel
            </ButtonLink>
            <ButtonLink href={`/dashboard/tournaments/${t.id}/entries/export`} variant="secondary">
              Export CSV
            </ButtonLink>
          </div>
        </div>
      </header>

      {entries.length === 0 ? (
        <EmptyState
          title="No entries yet"
          text="Add the first entry yourself, paste a whole list from Excel, or share the tournament's registration link — participants can then register online."
          action={
            <div className="flex flex-wrap gap-2">
              <ButtonLink href={`/dashboard/tournaments/${t.id}/entries/new`} variant="accent">
                Add entry
              </ButtonLink>
              <ButtonLink href={`/dashboard/tournaments/${t.id}/entries/paste`} variant="secondary">
                Paste from Excel
              </ButtonLink>
            </div>
          }
        />
      ) : (
        <>
          <section aria-labelledby="summary">
            <h2 id="summary" className="text-xs font-semibold uppercase tracking-widest text-muted">
              Summary
            </h2>
            <div className="mt-3 grid gap-px bg-line sm:grid-cols-4">
              <div className="bg-canvas p-4">
                <p className="font-display text-4xl font-black tabular-nums">{entries.length}</p>
                <p className="text-sm text-ink-2">entries in total</p>
              </div>
              <div className="bg-canvas p-4">
                <p className="font-display text-4xl font-black tabular-nums">
                  {(statusCounts.get("submitted") ?? 0) +
                    (statusCounts.get("awaiting_review") ?? 0)}
                </p>
                <p className="text-sm text-ink-2">awaiting review</p>
              </div>
              <div className="bg-canvas p-4">
                <p className="font-display text-4xl font-black tabular-nums">
                  {statusCounts.get("approved") ?? 0}
                </p>
                <p className="text-sm text-ink-2">approved</p>
              </div>
              <div className="bg-canvas p-4">
                <p className="font-display text-4xl font-black tabular-nums">
                  {statusCounts.get("waitlisted") ?? 0}
                </p>
                <p className="text-sm text-ink-2">waitlisted</p>
              </div>
            </div>
            <p className="mt-3 text-sm text-ink-2">
              Active entries: {countPay("paid")} paid, {countPay("partial")} partly paid,{" "}
              {countPay("unpaid")} unpaid
              {t.entry_fee === null ? " (no entry fee set)" : ""}. Net recorded:{" "}
              <span className="font-semibold">
                {formatMoney(recordedNet, t.entry_fee_currency)}
              </span>
              . Payments are recorded by organizers and not verified.
            </p>
          </section>

          <section aria-labelledby="list">
            <h2 id="list" className="sr-only">
              All entries
            </h2>
            <form
              method="get"
              className="mb-4 flex flex-wrap items-end gap-3"
            >
              <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-widest text-muted">
                Search
                <input
                  type="search"
                  name="q"
                  defaultValue={q}
                  placeholder="Name, phone, reference…"
                  className={inputClass + " w-56 normal-case tracking-normal"}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-widest text-muted">
                Status
                <select
                  name="status"
                  defaultValue={statusFilter}
                  className={selectClass + " w-44 normal-case tracking-normal"}
                >
                  <option value="">All statuses</option>
                  {Object.entries(STATUS_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-widest text-muted">
                Source
                <select
                  name="source"
                  defaultValue={sourceFilter}
                  className={selectClass + " w-40 normal-case tracking-normal"}
                >
                  <option value="">All sources</option>
                  <option value="online">Online</option>
                  <option value="manual">Manual</option>
                  <option value="paste">Excel paste</option>
                </select>
              </label>
              <Button type="submit" variant="secondary">Apply</Button>
              {filtersActive && (
                <ButtonLink href={`/dashboard/tournaments/${t.id}/entries`}>
                  Clear filters
                </ButtonLink>
              )}
            </form>
            {filtersActive && (
              <p className="mb-3 text-sm text-ink-2">
                {filtered.length} matching {filtered.length === 1 ? "entry" : "entries"}
                {filtered.length > 200 ? " (first 200 shown)" : ""}.
              </p>
            )}
            <div className="hidden border-b border-ink/20 pb-2 text-[11px] font-semibold uppercase tracking-widest text-muted sm:grid sm:grid-cols-[1fr_9rem_8rem_8rem] sm:gap-4 sm:px-2">
              <span>Entry</span>
              <span>Status</span>
              <span>Payment</span>
              <span>Added</span>
            </div>
            <ul className="border-t border-ink/20 sm:border-t-0">
              {pageEntries.map((e) => (
                <li key={e.id} className="border-b border-line">
                  <Link
                    href={`/dashboard/tournaments/${t.id}/entries/${e.id}`}
                    className="grid gap-1 py-3 hover:bg-surface sm:grid-cols-[1fr_9rem_8rem_8rem] sm:items-center sm:gap-4 sm:px-2"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <TeamLogo url={e.team?.logo_url} name={entryName(e)} size={28} className="h-7 w-7" />
                      <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {entryName(e)}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {SOURCE_LABELS[e.source] ?? e.source}
                        {e.reference ? ` · ${e.reference}` : ""}
                      </span>
                      </span>
                    </span>
                    <span>
                      <EntryStatusChip status={e.status} />
                    </span>
                    <span>
                      <PaymentChip
                        status={computePaymentStatus(
                          t.entry_fee,
                          paymentsByEntry.get(e.id) ?? [],
                          e.payment_override
                        )}
                      />
                    </span>
                    <span className="text-sm text-muted">
                      {formatDate(e.created_at.slice(0, 10))}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">
              Statuses: {Object.values(STATUS_LABELS).slice(1).join(", ")}.
            </p>
            <Pagination
              basePath={`/dashboard/tournaments/${t.id}/entries`}
              page={current}
              pageSize={pageSize}
              total={entries.length}
            />
          </section>
        </>
      )}
    </div>
  );
}

export default async function EntriesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const { page, pageSize } = parsePagination(sp);
  const q = typeof sp.q === "string" ? sp.q : "";
  const statusFilter = typeof sp.status === "string" ? sp.status : "";
  const sourceFilter = typeof sp.source === "string" ? sp.source : "";
  return (
    <Suspense fallback={<ListSkeleton rows={8} />}>
      <EntryList
        params={params}
        page={page}
        pageSize={pageSize}
        q={q}
        statusFilter={statusFilter}
        sourceFilter={sourceFilter}
      />
    </Suspense>
  );
}
