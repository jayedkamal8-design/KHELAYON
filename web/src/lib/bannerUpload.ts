"use server";

import { uploadImage } from "@/lib/media";

// Banner Studio uploads. Files land in per-tournament folders
// (media/tournaments/{tournament_id}/…) — writable only by that tournament's
// managers (storage policy + media_tournament_writable). The create flow
// stages files in the caller's own folder until the tournament row exists.
// Each pick produces a full 1600×900 image and a 640×360 thumbnail.

export type BannerUploadState =
  | { ok: false; message: string; url?: undefined; thumbUrl?: undefined }
  | { ok: true; message: string; url: string; thumbUrl: string };

async function uploadPair(
  subfolder: string,
  full: File,
  thumb: File
): Promise<BannerUploadState> {
  const main = await uploadImage("tournaments", full, { subfolder, prefix: "banner" });
  if ("error" in main) return { ok: false, message: main.error };
  const mini = await uploadImage("tournaments", thumb, { subfolder, prefix: "thumb" });
  if ("error" in mini) {
    return { ok: true, message: "Banner uploaded (thumbnail skipped).", url: main.url, thumbUrl: main.url };
  }
  return { ok: true, message: "Banner uploaded.", url: main.url, thumbUrl: mini.url };
}

// Edit-mode upload: straight into the tournament's own folder.
export async function uploadBannerAction(
  _previous: BannerUploadState | null,
  formData: FormData
): Promise<BannerUploadState> {
  const file = formData.get("file");
  const thumbFile = formData.get("thumb");
  const tournamentId = formData.get("tournamentId");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Choose an image first." };
  }
  if (!(thumbFile instanceof File) || thumbFile.size === 0) {
    return { ok: false, message: "Thumbnail missing — try the upload again." };
  }
  if (typeof tournamentId !== "string" || tournamentId === "") {
    return { ok: false, message: "Missing tournament." };
  }
  return uploadPair(tournamentId, file, thumbFile);
}

// Create-mode upload: the tournament row does not exist yet, so the pair is
// staged in the caller's own folder; the create action keeps the URLs.
export async function uploadBannerPendingAction(
  _previous: BannerUploadState | null,
  formData: FormData
): Promise<BannerUploadState> {
  const file = formData.get("file");
  const thumbFile = formData.get("thumb");
  const uid = formData.get("uid");
  if (!(file instanceof File) || file.size === 0 || !(thumbFile instanceof File)) {
    return { ok: false, message: "Choose an image first." };
  }
  if (typeof uid !== "string" || uid === "") {
    return { ok: false, message: "You must be signed in." };
  }
  return uploadPair(uid, file, thumbFile);
}
