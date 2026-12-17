import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { PublicNav } from "@/components/PublicNav";
import { TournamentBanner } from "@/components/public/TournamentBanner";
import { loadPublicTournament } from "@/lib/publicTournament";
import { formatDate, formatInfo } from "@/lib/tournamentMeta";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({
  params,
}: Params): Promise<Metadata> {
  const { slug } = await params;
  const { t, sport } = await loadPublicTournament(slug);
  const parts = [
    sport?.label ?? t.sport,
    t.start_date ? `starts ${formatDate(t.start_date)}` : null,
    t.venue_notes,
  ].filter(Boolean);
  const description =
    parts.length > 0
      ? `${t.name} — ${parts.join(" · ")}`
      : `${t.name} on Khelayon`;
  return {
    title: `${t.name} | Khelayon`,
    description,
    openGraph: {
      title: `${t.name} | Khelayon`,
      description,
      type: "website",
      images: t.banner_url ? [{ url: t.banner_url, width: 1600, height: 900 }] : undefined,
    },
    twitter: {
      title: `${t.name} | Khelayon`,
      description,
      card: t.banner_url ? "summary_large_image" : "summary",
      images: t.banner_url ? [t.banner_url] : undefined,
    },
  };
}

export default async function PublicTournamentLayout({
  params,
  children,
}: Params & { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main>
        <Suspense fallback={<div className="h-44 bg-night" aria-hidden />}>
          <PublicHero params={params} />
        </Suspense>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}

async function PublicHero({ params }: Params) {
  const { slug } = await params;
  const { t, sport, organizer } = await loadPublicTournament(slug);

  return (
    <>
      <TournamentBanner
        t={{
          ...t,
          organizerName: organizer?.org_name ?? null,
          logo_url: organizer?.org_logo_url ?? null,
        }}
      />
      <section className="bg-night text-white">
        <div className="mx-auto max-w-6xl px-5 py-10 lg:py-14">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-white/70">
            <span
              aria-hidden
              className={`h-2.5 w-2.5 ${sport?.dot ?? "bg-muted"}`}
            />
            {sport?.label ?? t.sport} ·{" "}
            {formatInfo(t.format)?.label ?? t.format}
          </p>
          <h1 className="mt-3 font-display text-4xl font-black uppercase leading-[0.95] tracking-tight sm:text-6xl">
            {t.name}
          </h1>
        </div>
      </section>
      <PublicNav slug={slug} />
    </>
  );
}
