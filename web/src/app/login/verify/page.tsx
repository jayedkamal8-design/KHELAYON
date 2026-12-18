import { Suspense } from "react";
import type { Metadata } from "next";
import { Loading } from "@/components/Loading";
import { sanitizeNextPath } from "@/lib/safeNext";
import { VerifyScreen } from "./VerifyScreen";

export const metadata: Metadata = {
  title: "Check your inbox — KHELAYON",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// Confirmation screen after requesting a sign-in link. The emailed link is
// verified by Supabase and lands on /auth/callback, which exchanges it for a
// server-verified session in the auth cookies — application code never sees
// or trusts the link token itself.
async function VerifyPanel({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const email = typeof sp.email === "string" ? sp.email.trim() : "";
  const next = sanitizeNextPath(typeof sp.next === "string" ? sp.next : null);
  return <VerifyScreen email={email} next={next} />;
}

export default function VerifyPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Loading />}>
      <VerifyPanel searchParams={searchParams} />
    </Suspense>
  );
}
