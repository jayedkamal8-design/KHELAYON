import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createPublicClient as createClient } from "@/lib/supabase/public";
import { loadPublicLive } from "@/lib/liveData";
import { deriveFootball } from "@/lib/footballLive";
import { UUID_PATTERN } from "@/lib/formState";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { LiveScoreboard, type LivePayload } from "@/components/live/LiveScoreboard";
import { Loading } from "@/components/Loading";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

async function LiveMatch({
  params,
}: {
  params: Promise<{ slug: string; matchId: string }>;
}) {
  const { slug, matchId } = await params;
  if (!SLUG.test(slug) || slug.length > 80 || !UUID_PATTERN.test(matchId)) notFound();

  const supabase = await createClient();
  const data = await loadPublicLive(supabase, slug, matchId);
  if (!data) notFound();

  const initial: LivePayload = {
    ...data,
    state: data.match.sport === "football" ? deriveFootball(data.events) : null,
  };

  return (
    <>
      <title>{`${data.match.homeName} v ${data.match.awayName} | Khelayon`}</title>
      <LiveScoreboard slug={slug} initial={initial} />
      <p className="mt-6 text-sm">
        <Link href={`/t/${slug}`} className="font-semibold underline">
          Back to {data.match.tournamentName}
        </Link>
      </p>
    </>
  );
}

export default function LiveMatchPage({
  params,
}: {
  params: Promise<{ slug: string; matchId: string }>;
}) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-5 py-10">
        <Suspense fallback={<Loading />}>
          <LiveMatch params={params} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
