import { createClient } from "@/lib/supabase/server";

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type UploadResult = { url: string } | { error: string };

/**
 * Validates and uploads an image into the shared `media` bucket, inside a
 * folder owned by the signed-in user (`{folder}/{uid}/…`) — the storage
 * policies only allow writing there. Returns the public URL.
 */
export async function uploadImage(
  folder: "avatars" | "orgs" | "tournaments",
  file: File
): Promise<UploadResult> {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return { error: "Use a JPG, PNG or WebP image." };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { error: "Image must be 2 MB or smaller." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in to upload images." };

  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `${folder}/${user.id}/${unique}.${ext}`;

  const { error } = await supabase.storage.from("media").upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (error) {
    console.error("media upload failed", error.message);
    return { error: "The image could not be uploaded. Please try again." };
  }

  const { data } = supabase.storage.from("media").getPublicUrl(path);
  return { url: data.publicUrl };
}
