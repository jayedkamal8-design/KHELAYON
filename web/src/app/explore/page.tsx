import Link from "next/link";
import { Suspense } from "react";
import { createPublicClient as createClient } from "@/lib/supabase/public";
import { supabaseLoadError } from "@/lib/logSupabaseError";
import { formatDate, formatFee, formatInfo, sportInfo } from "@/lib/tournamentMeta";
import { Loading } from "@/components/Loading";
import { TournamentBanner } from "@/components/public/TournamentBanner";

const PAGE_SIZE = 12;
const SPORTS = ["football", "cricket", "badminton"] as const;

type Search = Record<string, string | string[] | undefined>;
type TournamentCard = {
  id: string;
  name: string;
  slug: string;
  sport: string;
  description: string | null;
  format: string;
  start_date: string | null;
  registration_deadline: string | null;
  entry_fee: number | string | null;
  entry_fee_currency: string;
  venue_notes: string | null;
  banner_url: string | null;
  banner_thumb_url: string | null;
  banner_config: Record<string, unknown> | null;
};

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function cleanSearch(value: string): string {
  return value.replace(/[,%()]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

function queryHref(search: { q: string; sport: string; fee: string }, page: number) {
  const params = new URLSearchParams();
  if (search.q) params.set("q", search.q);
  if (search.sport) params.set("sport", search.sport);
  if (search.fee) params.set("fee", search.fee);
  params.set("page", String(page));
  return `/explore?${params.toString()}`;
}

function TournamentCardView({ tournament }: { tournament: TournamentCard }) {
  const sport = sportInfo(tournament.sport);
  const fee = formatFee(tournament.entry_fee, tournament.entry_fee_currency);
  const deadline = tournament.registration_deadline
    ? formatDate(tournament.registration_deadline)
    : "Not announced";

  return (
    <article className="flex h-full flex-col border border-line bg-surface transition hover:-translate-y-0.5 hover:shadow-md">
      <TournamentBanner t={tournament} thumb />
      <div className="flex flex-1 flex-col p-5">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-muted">
          <span className={`h-2.5 w-2.5 ${sport?.dot ?? "bg-muted"}`} />
          {sport?.label ?? tournament.sport}
        </span>
        <span className="rounded-full border border-line px-2.5 py-1 text-xs font-semibold">
          {fee === "Free" ? "Free entry" : fee}
        </span>
      </div>
      <h2 className="mt-4 font-display text-2xl font-black uppercase leading-tight tracking-tight">
        {tournament.name}
      </h2>
      <p className="mt-2 line-clamp-3 min-h-[4.5rem] text-sm text-ink-2">
        {tournament.description || "Tournament details and updates from the organizer."}
      </p>
      <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm">
        <div>
          <dt className="text-[10px] font-bold uppercase tracking-widest text-muted">Starts</dt>
          <dd className="mt-1 font-semibold">{formatDate(tournament.start_date)}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-bold uppercase tracking-widest text-muted">Registration deadline</dt>
          <dd className="mt-1 font-semibold">{deadline}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-[10px] font-bold uppercase tracking-widest text-muted">Format</dt>
          <dd className="mt-1 font-semibold">{formatInfo(tournament.format)?.label ?? tournament.format}</dd>
        </div>
      </dl>
      <div className="mt-auto pt-5">
        <Link
          href={`/t/${tournament.slug}`}
          className="inline-flex w-full items-center justify-center bg-ink px-4 py-3 text-sm font-bold text-white transition hover:bg-accent hover:text-ink"
        >
          View tournament <span aria-hidden className="ml-2">→</span>
        </Link>
      </div>
      </div>
    </article>
  );
}

async function ExploreResults({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const q = cleanSearch(one(params.q));
  const sport = SPORTS.includes(one(params.sport) as (typeof SPORTS)[number])
    ? one(params.sport)
    : "";
  const fee = ["free", "paid"].includes(one(params.fee)) ? one(params.fee) : "";
  const requestedPage = Math.max(1, Number.parseInt(one(params.page) || "1", 10) || 1);

  const supabase = await createClient();
  let request = supabase
    .from("tournaments")
    .select(
      "id, name, slug, sport, description, format, start_date, registration_deadline, entry_fee, entry_fee_currency, venue_notes, banner_url, banner_thumb_url, banner_config",
      { count: "exact" }
    )
    .eq("status", "published");

  if (q) request = request.ilike("name", `%${q}%`);
  if (sport) request = request.eq("sport", sport);
  if (fee === "free") request = request.eq("entry_fee", 0);
  if (fee === "paid") request = request.gt("entry_fee", 0);

  const from = (requestedPage - 1) * PAGE_SIZE;
  const { data, error, count } = await request
    .order("start_date", { ascending: true, nullsFirst: false })
    .range(from, from + PAGE_SIZE - 1);

  if (error) throw supabaseLoadError("explore.tournaments", error, "Could not load public tournaments");
  const tournaments = (data ?? []) as TournamentCard[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, pages);
  const filters = { q, sport, fee };

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 lg:py-14">
      <header className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-muted">The public tournament hub</p>
        <h1 className="mt-3 font-display text-5xl font-black uppercase leading-[0.92] tracking-tight sm:text-7xl">
          Find your next <span className="text-accent">game.</span>
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-ink-2">
          Discover published football, cricket and badminton tournaments. Compare dates, formats and entry fees before opening the tournament page.
        </p>
      </header>

      <form action="/explore" method="get" className="mt-9 grid gap-3 border border-line bg-surface p-4 sm:grid-cols-[1fr_12rem_10rem_auto] sm:items-end">
        <label className="block text-xs font-bold uppercase tracking-widest text-muted">
          Search tournaments
          <input
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Tournament name"
            maxLength={60}
            className="mt-2 block min-h-11 w-full border border-line bg-canvas px-3 text-sm font-normal text-ink outline-none focus:border-accent"
          />
        </label>
        <label className="block text-xs font-bold uppercase tracking-widest text-muted">
          Sport
          <select name="sport" defaultValue={sport} className="kh-select mt-2 block min-h-11 w-full border border-line bg-canvas px-3 text-sm font-normal text-ink">
            <option value="">All sports</option>
            <option value="football">Football</option>
            <option value="cricket">Cricket</option>
            <option value="badminton">Badminton</option>
          </select>
        </label>
        <label className="block text-xs font-bold uppercase tracking-widest text-muted">
          Entry fee
          <select name="fee" defaultValue={fee} className="kh-select mt-2 block min-h-11 w-full border border-line bg-canvas px-3 text-sm font-normal text-ink">
            <option value="">Any fee</option>
            <option value="free">Free</option>
            <option value="paid">Paid</option>
          </select>
        </label>
        <button type="submit" className="min-h-11 bg-accent px-6 text-sm font-bold text-ink hover:bg-ink hover:text-white">
          Search
        </button>
      </form>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          <strong className="text-ink">{total}</strong> published {total === 1 ? "tournament" : "tournaments"}
          {q ? ` matching “${q}”` : ""}
        </p>
        {(q || sport || fee) && (
          <Link href="/explore" className="text-sm font-semibold underline">Clear filters</Link>
        )}
      </div>

      {tournaments.length === 0 ? (
        <div className="mt-4 border border-dashed border-line bg-surface px-6 py-14 text-center">
          <p className="font-display text-2xl font-black uppercase">No tournaments found</p>
          <p className="mt-2 text-sm text-muted">Try another search or clear one of the filters.</p>
          <Link href="/explore" className="mt-5 inline-flex bg-ink px-5 py-3 text-sm font-bold text-white">Show all tournaments</Link>
        </div>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tournaments.map((tournament) => (
            <TournamentCardView key={tournament.id} tournament={tournament} />
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav aria-label="Tournament pages" className="mt-8 flex items-center justify-between border-t border-line pt-5">
          <Link
            aria-disabled={page <= 1}
            className={`text-sm font-semibold underline ${page <= 1 ? "pointer-events-none opacity-40" : ""}`}
            href={queryHref(filters, Math.max(1, page - 1))}
          >
            ← Previous
          </Link>
          <span className="text-xs font-semibold uppercase tracking-widest text-muted">Page {page} of {pages}</span>
          <Link
            aria-disabled={page >= pages}
            className={`text-sm font-semibold underline ${page >= pages ? "pointer-events-none opacity-40" : ""}`}
            href={queryHref(filters, Math.min(pages, page + 1))}
          >
            Next →
          </Link>
        </nav>
      )}

      <p className="mt-10 border-l-2 border-accent bg-surface p-4 text-sm text-muted">
        Registration happens on each tournament&apos;s page — open one to see
        its registration status, entry fee and details, and to register online.
      </p>
    </div>
  );
}

export default function ExplorePage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-5 py-12"><Loading label="Finding tournaments" /></div>}>
      <ExploreResults searchParams={searchParams} />
    </Suspense>
  );
}
