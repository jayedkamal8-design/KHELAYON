import { NextResponse } from "next/server";
import { createPublicClient as createClient } from "@/lib/supabase/public";
import { loadPublicLive } from "@/lib/liveData";
import { deriveFootball } from "@/lib/footballLive";
import { UUID_PATTERN } from "@/lib/formState";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const NO_STORE = { "Cache-Control": "no-store" };

// Polled every few seconds by the public live page. The score is calculated
// here, on the server, from the recorded events.
export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string; matchId: string }> }
) {
  const { slug, matchId } = await context.params;
  if (!SLUG.test(slug) || slug.length > 80 || !UUID_PATTERN.test(matchId)) {
    return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  }

  const supabase = await createClient();
  const data = await loadPublicLive(supabase, slug, matchId);
  if (!data) {
    return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  }

  return NextResponse.json(
    {
      ...data,
      state: data.match.sport === "football" ? deriveFootball(data.events) : null,
    },
    { headers: NO_STORE }
  );
}
