"use server";

import { uploadImage } from "@/lib/media";

// Immediate banner upload used by the BannerUpload client component: the
// file is stored in the caller's own media folder right away (so the preview
// is the real stored image) and the create/update forms carry the resulting
// URL as text.
export type BannerUploadState =
  | { ok: false; message: string; url?: undefined }
  | { ok: true; message: string; url: string };

export async function uploadBannerAction(
  _previous: BannerUploadState | null,
  formData: FormData
): Promise<BannerUploadState> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Choose an image first." };
  }
  const uploaded = await uploadImage("tournaments", file);
  if ("error" in uploaded) return { ok: false, message: uploaded.error };
  return { ok: true, message: "Banner uploaded.", url: uploaded.url };
}
