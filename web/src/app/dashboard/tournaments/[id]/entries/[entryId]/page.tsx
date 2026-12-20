import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOwnTournament } from "@/lib/tournamentAccess";
import { UUID_PATTERN } from "@/lib/formState";
import { EntryStatusChip, PaymentChip } from "@/components/dashboard/EntryChips";
import { TeamLogo } from "@/components/TeamLogo";
import {
  ENTRY_SELECT,
  PAYMENT_COLUMNS,
  SOURCE_LABELS,
  computePaymentStatus,
  entryName,
  formatMoney,
  methodLabel,
  paymentTotals,
  type EntryRow,
  type Payment,
} from "@/lib/entryMeta";
import { formatDate, participantLabel } from "@/lib/tournamentMeta";
import { OverrideForm, StatusForm } from "./EntryControls";
import { PaymentForm } from "./PaymentForm";
import { SquadPanel, type SquadPlayer } from "./SquadPanel";
import { Loading } from "@/components/Loading";
import { supabaseLoadError } from "@/lib/logSupabaseError";

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-line py-3">
      <dt className="text-[11px] font-semibold uppercase tracking-widest text-muted">
        {label}
      </dt>
      <dd className="mt-1 whitespace-pre-line">{value}</dd>
    </div>
  );
}

async function EntryDetail({
  params,
}: {
  params: Promise<{ id: string; entryId: string }>;
}) {
  const { id, entryId } = await params;
  if (!UUID_PATTERN.test(id) || !UUID_PATTERN.test(entryId)) notFound();

  const supabase = await createClient();
  const t = await getOwnTournament(supabase, id);
  if (!t) notFound();

  const { data, error } = await supabase
    .from("entries")
    .select(ENTRY_SELECT)
    .eq("id", entryId)
    .eq("tournament_id", id)
    .maybeSingle();
  if (error) throw supabaseLoadError("dashboard.entry.ldnotloadentry", error, "Could not load entry");
  if (!data) notFound();
  const e = data as unknown as EntryRow;

  let squad: SquadPlayer[] = [];
  if (e.kind === "team" && e.team?.id) {
    const { data: members } = await supabase
      .from("team_members")
      .select("id, full_name, shirt_number, is_active")
      .eq("team_id", e.team.id)
      .order("is_active", { ascending: false })
      .order("shirt_number", { ascending: true });
    squad = (members ?? []) as unknown as SquadPlayer[];
  }

  const { data: pay, error: payError } = await supabase
    .from("payments")
    .select(PAYMENT_COLUMNS)
    .eq("entry_id", entryId)
    .order("paid_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (payError) throw supabaseLoadError("dashboard.entry.otloadpayments", payError, "Could not load payments");
  const payments = (pay ?? []) as unknown as Payment[];

  const totals = paymentTotals(payments);
  const payStatus = computePaymentStatus(t.entry_fee, payments, e.payment_override);
  const fee = t.entry_fee === null ? null : Number(t.entry_fee);
  const balance = fee === null ? null : Math.max(0, fee - totals.net);

  return (
    <div className="space-y-10">
      <header>
        <div className="flex flex-wrap items-center gap-3">
          <EntryStatusChip status={e.status} />
          <PaymentChip status={payStatus} />
          <span className="text-sm text-muted">
            {t.name} · {participantLabel(e.kind === "team" ? "team" : e.kind)} · added{" "}
            {formatDate(e.created_at.slice(0, 10))} ·{" "}
            {SOURCE_LABELS[e.source] ?? e.source}
            {e.reference ? ` · ${e.reference}` : ""}
          </span>
        </div>
        <h1 className="mt-2 flex items-center gap-4 font-display text-5xl font-black uppercase leading-none tracking-tight">
          <TeamLogo url={e.team?.logo_url} name={entryName(e)} size={56} className="h-14 w-14" />
          {entryName(e)}
        </h1>
      </header>

      <section aria-labelledby="contacts">
        <h2 id="contacts" className="text-xs font-semibold uppercase tracking-widest text-muted">
          People (visible to organizers only)
        </h2>
        <dl className="mt-2 grid border-t border-ink/20 sm:grid-cols-2 sm:gap-x-10">
          {e.kind === "team" && (
            <>
              <Line label="Team" value={e.team?.name ?? "Not set"} />
              <Line label="Manager" value={e.team?.manager?.full_name ?? "Not set"} />
              <Line label="Manager phone" value={e.team?.manager?.phone ?? "Not set"} />
            </>
          )}
          {e.kind !== "team" && (
            <>
              <Line label="Player" value={e.participant?.full_name ?? "Not set"} />
              <Line label="Phone" value={e.participant?.phone ?? "Not set"} />
            </>
          )}
          {e.kind === "pair" && (
            <>
              <Line label="Partner" value={e.partner?.full_name ?? "Not set"} />
              <Line label="Partner phone" value={e.partner?.phone ?? "Not set"} />
            </>
          )}
          <Line label="Notes" value={e.notes ?? "None"} />
          <Line
            label="Rejection reason"
            value={e.rejection_reason ?? "None"}
          />
        </dl>
      </section>

      {e.kind === "team" && e.team?.id && (
        <SquadPanel
          tournamentId={t.id}
          entryId={e.id}
          teamId={e.team.id}
          players={squad}
        />
      )}

      <section aria-labelledby="manage" className="space-y-6 border border-line bg-surface p-5">
        <h2 id="manage" className="font-semibold">
          Manage entry
        </h2>
        <StatusForm key={e.status} tournamentId={t.id} entryId={e.id} status={e.status} />
        <OverrideForm
          key={e.payment_override ?? "none"}
          tournamentId={t.id}
          entryId={e.id}
          override={e.payment_override}
        />
      </section>

      <section aria-labelledby="payments">
        <h2 id="payments" className="text-xs font-semibold uppercase tracking-widest text-muted">
          Payments
        </h2>
        <dl className="mt-2 grid border-t border-ink/20 sm:grid-cols-2 sm:gap-x-10">
          <Line
            label="Entry fee"
            value={fee === null ? "Not set" : fee === 0 ? "Free" : formatMoney(fee, t.entry_fee_currency)}
          />
          <Line label="Net recorded" value={formatMoney(totals.net, t.entry_fee_currency)} />
          <Line
            label="Balance"
            value={balance === null ? "No fee set" : formatMoney(balance, t.entry_fee_currency)}
          />
          <Line label="Refunds recorded" value={formatMoney(totals.refunded, t.entry_fee_currency)} />
        </dl>
        <p className="mt-2 text-xs text-muted">
          These figures come from payments recorded by organizers. Khelayon does
          not check them against any bank or wallet, and does not process money.
        </p>

        {payments.length > 0 && (
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm tabular-nums">
              <caption className="sr-only">Recorded payments</caption>
              <thead>
                <tr className="border-b border-ink/20 text-left text-[11px] uppercase tracking-widest text-muted">
                  <th scope="col" className="py-2 pr-3 font-semibold">Date</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Type</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">Amount</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Method</th>
                  <th scope="col" className="py-2 font-semibold">Reference</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-b border-line">
                    <td className="py-2.5 pr-3">{formatDate(p.paid_on)}</td>
                    <td className="py-2.5 pr-3">{p.kind === "refund" ? "Refund" : "Payment"}</td>
                    <td className="py-2.5 pr-3 text-right font-semibold">
                      {p.kind === "refund" ? "−" : ""}
                      {formatMoney(p.amount, t.entry_fee_currency)}
                    </td>
                    <td className="py-2.5 pr-3">{methodLabel(p.method)}</td>
                    <td className="py-2.5">{p.reference ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-8 border border-line bg-surface p-5">
          <h3 className="font-semibold">Record a payment or refund</h3>
          <p className="mt-1 text-xs text-muted">
            Records are permanent. To correct a mistake, record a refund or an
            adjustment instead of deleting.
          </p>
          <div className="mt-4">
            <PaymentForm
              tournamentId={t.id}
              entryId={e.id}
              currency={t.entry_fee_currency}
            />
          </div>
        </div>
      </section>
    </div>
  );
}

export default function EntryDetailPage({
  params,
}: {
  params: Promise<{ id: string; entryId: string }>;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <EntryDetail params={params} />
    </Suspense>
  );
}
