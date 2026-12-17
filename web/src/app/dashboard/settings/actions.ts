"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { uploadImage } from "@/lib/media";
import { UUID_PATTERN, type ActionState } from "@/lib/formState";

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

function optionalText(
  formData: FormData,
  key: string,
  maxLength: number
): string | null {
  const v = text(formData, key);
  if (v === "") return null;
  return v.slice(0, maxLength);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_RE = /^https?:\/\/\S+$/;

function optionalUrl(formData: FormData, key: string): string | null {
  const v = text(formData, key);
  if (v === "") return null;
  if (v.length > 300 || !URL_RE.test(v)) return "";
  return v;
}

function imageFrom(formData: FormData, key: string): File | null {
  const v = formData.get(key);
  if (v instanceof File && v.size > 0) return v;
  return null;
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

/**
 * Full organizer profile: identity, bio, location, contact with privacy
 * control, social links and optional avatar — one form, one save.
 */
export async function updateOrganizerProfile(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const name = text(formData, "displayName");
  if (name.length < 1 || name.length > 80) {
    return { ok: false, message: "Enter a name between 1 and 80 characters." };
  }

  const bio = optionalText(formData, "bio", 500);
  const location = optionalText(formData, "location", 120);

  const contactEmail = text(formData, "contactEmail");
  if (contactEmail !== "" && !EMAIL_RE.test(contactEmail)) {
    return { ok: false, message: "Enter a valid contact email or leave it empty." };
  }
  const contactPhone = text(formData, "contactPhone");
  if (contactPhone.length > 30) {
    return { ok: false, message: "Contact phone must be 30 characters or fewer." };
  }
  const visibility = text(formData, "contactVisibility");
  if (!["private", "public"].includes(visibility)) {
    return { ok: false, message: "Choose how your contact details are shared." };
  }

  const facebook = optionalUrl(formData, "facebook");
  const instagram = optionalUrl(formData, "instagram");
  const youtube = optionalUrl(formData, "youtube");
  const website = optionalUrl(formData, "website");
  if ([facebook, instagram, youtube, website].includes("")) {
    return {
      ok: false,
      message: "Social links must start with http:// or https://.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const patch: Record<string, unknown> = {
    display_name: name,
    bio,
    location,
    contact_email: contactEmail === "" ? null : contactEmail.slice(0, 254),
    contact_phone: contactPhone === "" ? null : contactPhone,
    contact_visibility: visibility,
    facebook_url: facebook,
    instagram_url: instagram,
    youtube_url: youtube,
    website_url: website,
  };

  const avatar = imageFrom(formData, "avatar");
  if (avatar) {
    const uploaded = await uploadImage("avatars", avatar);
    if ("error" in uploaded) return { ok: false, message: uploaded.error };
    patch.avatar_url = uploaded.url;
  }

  const { data, error } = await supabase
    .from("profiles")
    .update(patch)
    .eq("id", user.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error("updateOrganizerProfile failed", error?.message);
    return {
      ok: false,
      message: "Your profile could not be saved. Please try again.",
    };
  }
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Profile saved." };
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

  const location = optionalText(formData, "location", 120);
  const description = optionalText(formData, "description", 400);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const patch: Record<string, unknown> = { name, location, description };

  const logo = imageFrom(formData, "logo");
  if (logo) {
    const uploaded = await uploadImage("orgs", logo);
    if ("error" in uploaded) return { ok: false, message: uploaded.error };
    patch.logo_url = uploaded.url;
  }

  const { data, error } = await supabase
    .from("organizations")
    .update(patch)
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return {
      ok: false,
      message: "The workspace could not be saved. Only its owner can do that.",
    };
  }
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Workspace saved." };
}
