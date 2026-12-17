import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN } from "@/lib/formState";
import { ButtonLink } from "@/components/Button";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { EntryStatusChip, PaymentChip } from "@/components/dashboard/EntryChips";
import {
  ENTRY_SELECT,
  INACTIVE_STATUSES,
  PAYMENT_COLUMNS,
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

async function EntryList({
  params,
  page,
  pageSize,
}: {
  params: Promise<{ id: string }>;
  page: number;
  pageSize: number;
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
  if (error) throw new Error("Could not load entries");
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
    if (payError) throw new Error("Could not load payments");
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

  // The summary above covers ALL entries; the list below shows one page.
  const pages = Math.max(1, Math.ceil(entries.length / pageSize));
  const current = Math.min(page, pages);
  const start = (current - 1) * pageSize;
  const pageEntries = entries.slice(start, start + pageSize);

  return (
    <div className="space-y-10">
      <header>
        <Link
          href={`/dashboard/tournaments/${t.id}`}
          className="text-sm font-semibold underline"
        >
          Back to {t.name}
        </Link>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-muted">
              {participantLabel(t.participant_type)} · Registration closes{" "}
              {formatDate(t.registration_deadline)}
            </p>
            <h1 className="mt-1 font-display text-5xl font-black uppercase tracking-tight">
              Entries
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={`/dashboard/tournaments/${t.id}/entries/new`} variant="accent">
              Add entry
            </ButtonLink>
            <ButtonLink href={`/dashboard/tournaments/${t.id}/entries/paste`} variant="secondary">
              Paste from Excel
            </ButtonLink>
          </div>
        </div>
      </header>

      {entries.length === 0 ? (
        <EmptyState
          title="No entries yet"
          text="Add the first entry yourself, or paste a whole list from Excel. Online registration for participants is not available yet."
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
                  {statusCounts.get("submitted") ?? 0}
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
                    <span className="truncate font-medium">{entryName(e)}</span>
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
  const { page, pageSize } = parsePagination(await searchParams);
  return (
    <Suspense fallback={<ListSkeleton rows={8} />}>
      <EntryList params={params} page={page} pageSize={pageSize} />
    </Suspense>
  );
}
