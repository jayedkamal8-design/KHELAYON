import { getSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export default async function Home() {
  const supabase = getSupabase();
  let status = "Database not configured";

  if (supabase) {
    const { count, error } = await supabase
      .from("tournaments")
      .select("*", { count: "exact", head: true });
    status = error
      ? "Database connection problem"
      : `Database connected (${count ?? 0} published tournaments)`;
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-white px-6 text-center">
      <h1 className="text-5xl font-bold tracking-tight text-gray-900">
        KHELAYON
      </h1>
      <p className="mt-4 max-w-md text-lg text-gray-600">
        Tournament operations made simple.
      </p>
      <p className="mt-8 rounded-full bg-gray-100 px-4 py-2 text-sm text-gray-600">
        {status}
      </p>
    </main>
  );
}
