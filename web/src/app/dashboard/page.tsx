import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function DashboardContent() {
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

  const { data: workspaces } = await supabase
    .from("organizations")
    .select("id, name, type")
    .order("created_at");

  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-3xl font-bold text-gray-900">
        Welcome, {profile?.display_name ?? "organizer"}
      </h1>

      <h2 className="mt-10 text-lg font-semibold text-gray-900">
        Your workspaces
      </h2>
      <ul className="mt-3 space-y-2">
        {(workspaces ?? []).map((w) => (
          <li key={w.id} className="rounded-lg bg-gray-100 px-4 py-3 text-gray-800">
            {w.name}{" "}
            <span className="text-sm text-gray-500">({w.type})</span>
          </li>
        ))}
        {(workspaces ?? []).length === 0 && (
          <li className="text-gray-500">No workspace found.</li>
        )}
      </ul>

      <form action="/auth/signout" method="post" className="mt-10">
        <button className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700">
          Sign out
        </button>
      </form>
    </main>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={<p className="px-6 py-16 text-gray-500">Loading...</p>}
    >
      <DashboardContent />
    </Suspense>
  );
}
