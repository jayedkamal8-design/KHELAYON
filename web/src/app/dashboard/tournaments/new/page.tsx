import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Loading } from "@/components/Loading";
import { NewTournamentForm } from "./NewTournamentForm";

async function NewTournamentLoader() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .maybeSingle();

  return <NewTournamentForm userId={user.id} organizerName={profile?.display_name ?? null} />;
}

export default function NewTournamentPage() {
  return (
    <div className="space-y-8">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">
          Three short steps
        </p>
        <h1 className="mt-1 font-display text-5xl font-black uppercase tracking-tight">
          New tournament
        </h1>
      </header>
      <Suspense fallback={<Loading />}>
        <NewTournamentLoader />
      </Suspense>
    </div>
  );
}
