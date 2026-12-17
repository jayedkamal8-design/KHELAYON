import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Server-side Super Admin guard. Membership lives ONLY in platform_admins,
// granted from the Supabase SQL editor — no profile field or client request
// can grant it. Every /admin page and server action calls this.
export async function requireAdmin(): Promise<{ userId: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase.rpc("is_platform_admin");
  if (error || data !== true) redirect("/dashboard");
  return { userId: user.id };
}
