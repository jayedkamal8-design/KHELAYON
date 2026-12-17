import { createClient } from "@/lib/supabase/server";

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type UploadResult = { url: string } | { error: string };

/**
 * Validates and uploads an image into the shared `media` bucket. By default
 * the file lands in the caller's own folder (`{folder}/{uid}/…`); with
 * `subfolder` it lands in `{folder}/{subfolder}/…` (per-tournament media —
 * the storage policies only allow that for the tournament's managers).
 * Returns the public URL. Binaries stay in Storage; rows store URLs only.
 */
export async function uploadImage(
  folder: "avatars" | "orgs" | "tournaments",
  file: File,
  opts?: { subfolder?: string; prefix?: string }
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

  // Server-side plan quota (plans.limits.storage_mb) before touching Storage.
  const { error: quotaError } = await supabase.rpc("assert_storage_quota", {
    p_bytes: file.size,
  });
  if (quotaError && quotaError.code === "P0001") {
    return { error: quotaError.message };
  }

  // subfolder must be the caller's own uid or a tournament uuid — anything
  // else is refused here and again by the storage policies.
  let sub = user.id;
  if (opts?.subfolder) {
    const candidate = opts.subfolder;
    const uuidLike = /^[0-9a-f-]{36}$/i.test(candidate);
    if (candidate !== user.id && !uuidLike) {
      return { error: "Invalid upload location." };
    }
    sub = candidate;
  }

  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const prefix = opts?.prefix ? `${opts.prefix}-` : "";
  const path = `${folder}/${sub}/${prefix}${unique}.${ext}`;

  const { error } = await supabase.storage.from("media").upload(path, file, {
    contentType: file.type,
    upsert: false,
    cacheControl: "31536000, immutable",
  });
  if (error) {
    console.error("media upload failed", error.message);
    return { error: "The image could not be uploaded. Please try again." };
  }

  const { data } = supabase.storage.from("media").getPublicUrl(path);
  return { url: data.publicUrl };
}
