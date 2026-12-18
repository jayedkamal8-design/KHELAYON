import { Suspense } from "react";
import type { Metadata } from "next";
import { Loading } from "@/components/Loading";
import { sanitizeNextPath } from "@/lib/safeNext";
import { LoginScreen } from "./LoginScreen";

export const metadata: Metadata = {
  title: "Sign in — KHELAYON",
  description: "Sign in to Khelayon with an email sign-in link or Google.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// searchParams is read inside the Suspense child (Cache Components rule:
// keep the page top level cookie-free) so the card itself server-renders
// per request with the real ?next= / ?error= values.
async function LoginPanel({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const next = sanitizeNextPath(typeof sp.next === "string" ? sp.next : null);
  const errorKind = typeof sp.error === "string" ? sp.error : null;
  return <LoginScreen next={next} linkErrorKind={errorKind} />;
}

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Loading />}>
      <LoginPanel searchParams={searchParams} />
    </Suspense>
  );
}
