import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ListSkeleton } from "@/components/Skeleton";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { createPublicClient as createClient } from "@/lib/supabase/public";
import { supabaseLoadError } from "@/lib/logSupabaseError";
import { formatDate, formatFee, sportInfo } from "@/lib/tournamentMeta";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type OrganizerRow = {
  org_id: string;
  org_name: string;
  org_logo_url: string | null;
  org_location: string | null;
  org_description: string | null;
  organizer_name: string;
  organizer_avatar_url: string | null;
  organizer_bio: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  facebook_url: string | null;
  instagram_url: string | null;
  youtube_url: string | null;
  website_url: string | null;
};

type PublicTournamentRow = {
  id: string;
  name: string;
  slug: string;
  sport: string;
  start_date: string | null;
  entry_fee: number | string | null;
  entry_fee_currency: string;
};

const SOCIALS: { key: keyof OrganizerRow; label: string }[] = [
  { key: "facebook_url", label: "Facebook" },
  { key: "instagram_url", label: "Instagram" },
  { key: "youtube_url", label: "YouTube" },
  { key: "website_url", label: "Website" },
];

function isHttp(value: string | null): value is string {
  return !!value && /^https?:\/\//.test(value);
}

export default function OrganizerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-5 py-12"><ListSkeleton rows={4} /></div>}>
      <OrganizerContent params={params} />
    </Suspense>
  );
}

async function OrganizerContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_organizer", {
    p_org_id: id,
  });
  if (error) throw supabaseLoadError("org.organizer.tloadorganizer", error, "Could not load organizer");
  const organizer = ((data ?? [])[0] ?? null) as OrganizerRow | null;
  if (!organizer) notFound();

  const { data: tournamentRows, error: tError } = await supabase
    .from("tournaments")
    .select(
      "id, name, slug, sport, start_date, entry_fee, entry_fee_currency"
    )
    .eq("organization_id", id)
    .eq("status", "published")
    .order("start_date", { ascending: true, nullsFirst: false });
  if (tError) throw supabaseLoadError("org.tournaments", tError, "Could not load tournaments");
  const tournaments = (tournamentRows ?? []) as PublicTournamentRow[];

  const socialLinks = SOCIALS.filter(({ key }) =>
    isHttp(organizer[key] as string | null)
  );

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 py-10">
        <section className="border border-line bg-surface p-6 lg:p-8">
          <div className="flex flex-wrap items-start gap-5">
            {organizer.org_logo_url || organizer.organizer_avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={
                  organizer.org_logo_url ?? organizer.organizer_avatar_url ?? ""
                }
                alt=""
                className="h-20 w-20 border border-line object-cover"
              />
            ) : (
              <div
                aria-hidden
                className="flex h-20 w-20 items-center justify-center bg-ink font-display text-3xl font-black text-white"
              >
                {organizer.org_name.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-widest text-muted">
                Organizer
                {organizer.org_location ? ` · ${organizer.org_location}` : ""}
              </p>
              <h1 className="mt-1 font-display text-4xl font-black uppercase leading-none tracking-tight sm:text-5xl">
                {organizer.org_name}
              </h1>
              <p className="mt-2 text-sm text-muted">
                Run by {organizer.organizer_name}
                {organizer.organizer_bio ? (
                  <span className="block max-w-2xl whitespace-pre-line text-ink-2">
                    {organizer.organizer_bio}
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          {organizer.org_description && (
            <p className="mt-5 max-w-3xl whitespace-pre-line text-ink-2">
              {organizer.org_description}
            </p>
          )}

          {(socialLinks.length > 0 ||
            organizer.contact_email ||
            organizer.contact_phone) && (
            <div className="mt-6 flex flex-wrap gap-3 border-t border-line pt-5">
              {socialLinks.map(({ key, label }) => (
                <a
                  key={label}
                  href={organizer[key] as string}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="border border-line px-3 py-1.5 text-xs font-bold uppercase tracking-widest text-ink transition hover:bg-canvas"
                >
                  {label}
                </a>
              ))}
              {organizer.contact_email && (
                <a
                  href={`mailto:${organizer.contact_email}`}
                  className="border border-line px-3 py-1.5 text-xs font-bold uppercase tracking-widest text-ink transition hover:bg-canvas"
                >
                  Email
                </a>
              )}
              {organizer.contact_phone && (
                <a
                  href={`tel:${organizer.contact_phone.replace(/\s+/g, "")}`}
                  className="border border-line px-3 py-1.5 text-xs font-bold uppercase tracking-widest text-ink transition hover:bg-canvas"
                >
                  Call
                </a>
              )}
            </div>
          )}
        </section>

        <h2 className="mt-10 text-xs font-semibold uppercase tracking-widest text-muted">
          Published tournaments ({tournaments.length})
        </h2>
        {tournaments.length === 0 ? (
          <p className="mt-4 border border-dashed border-line bg-surface p-5 text-sm text-muted">
            No published tournaments right now — check back soon.
          </p>
        ) : (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tournaments.map((t) => {
              const sport = sportInfo(t.sport);
              return (
                <li key={t.id}>
                  <Link
                    href={`/t/${t.slug}`}
                    className="flex h-full flex-col border border-line bg-surface p-5 transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-muted">
                      <span
                        aria-hidden
                        className={`h-2.5 w-2.5 ${sport?.dot ?? "bg-muted"}`}
                      />
                      {sport?.label ?? t.sport}
                      {t.start_date ? ` · ${formatDate(t.start_date)}` : ""}
                    </span>
                    <span className="mt-3 font-display text-2xl font-black uppercase leading-tight tracking-tight">
                      {t.name}
                    </span>
                    <span className="mt-auto pt-4 text-sm font-semibold text-muted">
                      {formatFee(t.entry_fee, t.entry_fee_currency)} · View
                      tournament →
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
