"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { UUID_PATTERN, type ActionState } from "@/lib/formState";

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export async function updateProfileName(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const name = text(formData, "displayName");
  if (name.length < 1 || name.length > 80) {
    return { ok: false, message: "Enter a name between 1 and 80 characters." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("profiles")
    .update({ display_name: name })
    .eq("id", user.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return { ok: false, message: "Your name could not be saved. Please try again." };
  }
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Name saved." };
}

export async function renameWorkspace(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const id = text(formData, "id");
  const name = text(formData, "name");
  if (!UUID_PATTERN.test(id)) return { ok: false, message: "Workspace not found." };
  if (name.length < 2 || name.length > 120) {
    return { ok: false, message: "Enter a name between 2 and 120 characters." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("organizations")
    .update({ name })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return {
      ok: false,
      message: "The workspace could not be renamed. Only its owner can do that.",
    };
  }
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Workspace renamed." };
}
