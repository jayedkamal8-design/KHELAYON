"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/Button";
import { uploadBannerAction } from "@/lib/bannerUpload";

const MAX_BYTES = 2 * 1024 * 1024;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];

// Centre-crop to 16:9 at 1600×900 via canvas before upload: one consistent
// landscape banner everywhere, and real compression on the way in.
async function coverCrop169(file: File): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const targetW = 1600;
    const targetH = 900;
    const scale = Math.max(targetW / bitmap.width, targetH / bitmap.height);
    const w = bitmap.width * scale;
    const h = bitmap.height * scale;
    const x = (w - targetW) / 2;
    const y = (h - targetH) / 2;
    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, -x, -y, w, h);
    bitmap.close();
    const type = file.type === "image/png" ? "image/png" : "image/webp";
    return await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), type, 0.85)
    );
  } catch {
    return null;
  }
}

export function BannerUpload({
  currentUrl,
  disabled,
}: {
  currentUrl?: string | null;
  disabled?: boolean;
}) {
  // Hidden inputs the create/update forms read.
  const [bannerUrl, setBannerUrl] = useState(currentUrl ?? "");
  const [removed, setRemoved] = useState(false);
  const [preview, setPreview] = useState<string | null>(currentUrl ?? null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, startTransition] = useTransition();

  function upload(file: File) {
    startTransition(async () => {
      setError("");
      setSaved(false);
      const fd = new FormData();
      fd.set("file", file);
      const res = await uploadBannerAction(null, fd);
      if (res.ok) {
        setBannerUrl(res.url);
        setRemoved(false);
        setSaved(true);
      } else {
        setError(res.message);
      }
    });
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) {
      setError("Use a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("The image must be 2 MB or smaller.");
      return;
    }
    void (async () => {
      const cropped = await coverCrop169(file);
      if (!cropped) {
        setError("That image could not be processed. Try a different file.");
        return;
      }
      const out = new File([cropped], file.name, {
        type: cropped.type === "image/png" ? "image/png" : "image/webp",
      });
      setPreview(URL.createObjectURL(out));
      upload(out);
    })();
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="border border-line bg-surface p-5">
      <h3 className="font-semibold">Tournament banner</h3>
      <p className="mt-1 max-w-2xl text-sm text-ink-2">
        Landscape image — we crop it to 16:9 (1600 × 900 works best). JPG, PNG
        or WebP, up to 2 MB. Shown on the public page, Explore and sharing
        previews. Without one, a default KHELAYON banner is used.
      </p>

      <input type="hidden" name="bannerUrl" value={bannerUrl} />
      <input type="hidden" name="bannerRemove" value={removed ? "1" : "0"} />

      <div className="mt-4">
        <div className="relative aspect-[16/9] w-full max-w-xl overflow-hidden border border-line bg-canvas">
          {preview && !removed ? (
            // eslint-disable-next-line @next/next/no-img-element -- storage URL preview
            <img src={preview} alt="Banner preview" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-night via-ink to-night">
              <p className="font-display text-xl font-black uppercase tracking-widest text-white/80">
                KHELAYON banner preview
              </p>
            </div>
          )}
          {uploading && (
            <p className="absolute inset-x-0 bottom-0 bg-ink/80 px-3 py-1.5 text-xs font-semibold text-white">
              Uploading…
            </p>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={onPick}
            disabled={disabled || uploading}
            className="text-sm"
            aria-label="Choose banner image"
          />
          {preview && !removed && (
            <Button
              type="button"
              variant="secondary"
              disabled={disabled}
              onClick={() => {
                setRemoved(true);
                setPreview(null);
                setBannerUrl("");
                setError("");
                setSaved(false);
              }}
            >
              Remove banner
            </Button>
          )}
          {removed && (
            <Button
              type="button"
              variant="secondary"
              disabled={disabled}
              onClick={() => {
                setRemoved(false);
                setPreview(currentUrl ?? null);
                setBannerUrl(currentUrl ?? "");
              }}
            >
              Undo remove
            </Button>
          )}
        </div>

        {error && (
          <p role="alert" className="mt-2 text-sm font-semibold text-danger">
            {error}
          </p>
        )}
        {saved && (
          <p role="status" className="mt-2 text-sm font-semibold text-success">
            Banner ready — save the form to apply it.
          </p>
        )}
      </div>
    </div>
  );
}
