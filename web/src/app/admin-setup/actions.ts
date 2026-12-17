"use server";

import { timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/formState";

// One-time Super Admin bootstrap. The secret lives ONLY in the server env
// (ADMIN_BOOTSTRAP_SECRET) and is compared here, server-side, in constant
// time. The database function refuses once any platform admin exists, so this
// route is permanently dead afterwards — even if the env var is still set.
export async function bootstrapAdmin(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const secret = String(formData.get("secret") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const expected = process.env.ADMIN_BOOTSTRAP_SECRET ?? "";

  if (!expected) {
    return {
      ok: false,
      message:
        "Bootstrap is not armed: set ADMIN_BOOTSTRAP_SECRET in the deployment environment first.",
    };
  }
  if (confirm !== "GRANT") {
    return { ok: false, message: 'Type GRANT in the confirmation box to proceed.' };
  }

  const a = Buffer.from(secret);
  const b = Buffer.from(expected);
  const matches = a.length === b.length && timingSafeEqual(a, b);
  if (!matches) {
    return { ok: false, message: "The setup secret is incorrect." };
  }

  const { error } = await supabase.rpc("admin_bootstrap_grant", {
    p_user: user.id,
  });
  if (error) {
    return {
      ok: false,
      message:
        error.message.includes("already exists") || error.message.includes("Bootstrap is closed")
          ? "Bootstrap is already complete — the first Super Admin exists."
          : `Bootstrap failed: ${error.message}`,
    };
  }

  redirect("/admin");
}
