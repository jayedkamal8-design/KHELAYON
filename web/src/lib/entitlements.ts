import type { SupabaseClient } from "@supabase/supabase-js";

// Server-side entitlements (plan, limits, features, promo, suspension).
// ALWAYS read on the server — never trust a client copy.
export type Entitlements = {
  plan: string;
  plan_name: string;
  source: "free" | "subscription" | "trial" | "admin_grant" | "promo" | "anonymous";
  is_premium: boolean;
  expires_at: string | null;
  is_suspended: boolean;
  limits: Record<string, number | string | boolean>;
  features: Record<string, boolean>;
};

export async function getEntitlements(supabase: SupabaseClient): Promise<Entitlements | null> {
  const { data, error } = await supabase.rpc("my_entitlements");
  if (error || !data) return null;
  return data as Entitlements;
}

// Throws a friendly Error when the signed-in user is suspended or lacks the
// feature/limit. Used by server actions before any privileged write.
export async function assertEntitled(
  supabase: SupabaseClient,
  feature: string
): Promise<void> {
  const { error } = await supabase.rpc("assert_entitled", {
    p_feature: feature,
    p_context: {},
  });
  if (error) {
    throw new Error(
      error.message.startsWith("This account") ||
        error.message.startsWith("Your plan")
        ? error.message
        : "Your plan does not allow this action."
    );
  }
}
