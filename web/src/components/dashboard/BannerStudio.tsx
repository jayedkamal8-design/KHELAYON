"use client";

import { useTransition, useState } from "react";
import { Button } from "@/components/Button";
import { inputClass, selectClass } from "@/components/dashboard/FormField";
import {
  ACCENT_PRESETS,
  DEFAULT_BANNER_CONFIG,
  parseBannerConfig,
  templatesForSport,
  type BannerConfig,
} from "@/lib/bannerConfig";
import {
  uploadBannerAction,
  uploadBannerPendingAction,
  type BannerUploadState,
} from "@/lib/bannerUpload";
import { GeneratedBanner, type BannerSource } from "@/components/public/GeneratedBanner";

const MAX_BYTES = 2 * 1024 * 1024;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];

async function coverCrop(file: File, w: number, h: number, type: string): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.max(w / bitmap.width, h / bitmap.height);
    const dw = bitmap.width * scale;
    const dh = bitmap.height * scale;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, (w - dw) / 2, (h - dh) / 2, dw, dh);
    bitmap.close();
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, 0.85));
  } catch {
    return null;
  }
}

const POSITIONS = [
  { value: "20% 20%", label: "Top left" },
  { value: "50% 20%", label: "Top" },
  { value: "80% 20%", label: "Top right" },
  { value: "20% 50%", label: "Left" },
  { value: "50% 50%", label: "Center" },
  { value: "80% 50%", label: "Right" },
  { value: "20% 80%", label: "Bottom left" },
  { value: "50% 80%", label: "Bottom" },
  { value: "80% 80%", label: "Bottom right" },
];

// Tournament Banner Studio: live generated-design preview, custom image with
// crop anchor, ready-made sport templates, accent colors and text controls.
// The parent form reads bannerConfig / bannerUrl / bannerThumbUrl /
// bannerRemove from the hidden inputs below.
export function BannerStudio({
  sport,
  name,
  startDate,
  organizerName,
  logoUrl,
  initialConfig,
  currentUrl,
  currentThumb,
  tournamentId,
  userId,
  mode,
}: {
  sport: string;
  name: string;
  startDate: string | null;
  organizerName: string | null;
  logoUrl: string | null;
  initialConfig: unknown;
  currentUrl: string | null;
  currentThumb: string | null;
  tournamentId: string | null;
  userId: string;
  mode: "create" | "edit";
}) {
  const [config, setConfig] = useState<BannerConfig>(
    () => parseBannerConfig(initialConfig) ?? { ...DEFAULT_BANNER_CONFIG }
  );
  const [image, setImage] = useState<{ url: string; thumbUrl: string } | null>(
    currentUrl ? { url: currentUrl, thumbUrl: currentThumb || currentUrl } : null
  );
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [mobilePreview, setMobilePreview] = useState(false);
  const [uploading, startTransition] = useTransition();

  const source: BannerSource = {
    name,
    sport,
    format: null,
    start_date: startDate,
    banner_url: image && !removed ? image.url : null,
    banner_thumb_url: image && !removed ? image.thumbUrl : null,
    banner_config: config,
    logo_url: logoUrl,
    organizerName,
  };

  function set<K extends keyof BannerConfig>(key: K, value: BannerConfig[K]) {
    setConfig((prev) => ({ ...prev, [key]: value }));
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
    setError("");
    setStatus("");
    startTransition(async () => {
      const full = await coverCrop(file, 1600, 900, file.type === "image/png" ? "image/png" : "image/webp");
      const mini = await coverCrop(file, 640, 360, "image/webp");
      if (!full || !mini) {
        setError("That image could not be processed. Try a different file.");
        return;
      }
      const fullFile = new File([full], file.name, { type: full.type });
      const miniFile = new File([mini], "thumb.webp", { type: "image/webp" });
      const fd = new FormData();
      fd.set("file", fullFile);
      fd.set("thumb", miniFile);
      if (mode === "edit" && tournamentId) {
        fd.set("tournamentId", tournamentId);
      } else {
        fd.set("uid", userId);
      }
      const res: BannerUploadState =
        mode === "edit" && tournamentId
          ? await uploadBannerAction(null, fd)
          : await uploadBannerPendingAction(null, fd);
      if (res.ok) {
        setImage({ url: res.url, thumbUrl: res.thumbUrl });
        setRemoved(false);
        setStatus(res.message + " Save the form to apply everything.");
      } else {
        setError(res.message);
      }
    });
    e.target.value = "";
  }

  return (
    <section className="border border-line bg-surface">
      <div className="border-b border-line px-5 py-4">
        <h3 className="font-semibold">Tournament Banner Studio</h3>
        <p className="mt-1 text-sm text-ink-2">
          Design the banner your tournament is recognised by. Pick a template and
          accent, fine-tune the text, or upload your own 16:9 image — the preview
          is exactly what the world sees.
        </p>
      </div>

      {/* Hidden inputs the parent form submits */}
      <input type="hidden" name="bannerConfig" value={JSON.stringify(config)} />
      <input type="hidden" name="bannerUrl" value={image && !removed ? image.url : ""} />
      <input type="hidden" name="bannerThumbUrl" value={image && !removed ? image.thumbUrl : ""} />
      <input type="hidden" name="bannerRemove" value={removed ? "1" : "0"} />

      <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* ---------------- Controls ---------------- */}
        <div className="space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-muted">Template</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {templatesForSport(sport).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => set("template", tpl.id)}
                  className={`border px-2 py-2 text-left text-xs font-semibold ${
                    config.template === tpl.id
                      ? "border-accent bg-accent/10 text-ink"
                      : "border-line text-ink-2 hover:border-ink/40"
                  }`}
                >
                  {tpl.label}
                  <span className="mt-0.5 block text-[10px] font-normal text-muted">{tpl.family}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-muted">Accent color</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {ACCENT_PRESETS.map((a) => (
                <button
                  key={a.hex}
                  type="button"
                  title={a.label}
                  onClick={() => set("accent", a.hex)}
                  aria-label={a.label}
                  className={`h-8 w-8 rounded-full border-2 ${
                    config.accent === a.hex ? "border-ink" : "border-transparent"
                  }`}
                  style={{ background: a.hex }}
                />
              ))}
              <input
                type="color"
                value={config.accent}
                onChange={(e) => set("accent", e.target.value)}
                className="h-8 w-10 cursor-pointer border border-line bg-canvas"
                aria-label="Custom accent color"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-muted">
              Title override (blank = tournament name)
              <input
                value={config.title}
                onChange={(e) => set("title", e.target.value)}
                maxLength={60}
                className={inputClass + " mt-1 block"}
                placeholder={name}
              />
            </label>
            <label className="text-xs font-semibold text-muted">
              Subtitle (optional)
              <input
                value={config.subtitle}
                onChange={(e) => set("subtitle", e.target.value)}
                maxLength={80}
                className={inputClass + " mt-1 block"}
                placeholder="e.g. Summer Championship 2026"
              />
            </label>
            <label className="text-xs font-semibold text-muted">
              Text position
              <select
                value={config.textPosition}
                onChange={(e) => set("textPosition", e.target.value as BannerConfig["textPosition"])}
                className={selectClass + " mt-1 block"}
              >
                <option value="bottom-left">Bottom left</option>
                <option value="bottom-center">Bottom center</option>
                <option value="center">Center</option>
                <option value="top-left">Top left</option>
              </select>
            </label>
            <label className="flex items-end gap-2 pb-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={config.showDetails}
                onChange={(e) => set("showDetails", e.target.checked)}
                className="h-4 w-4"
              />
              Show sport, format, date &amp; organizer
            </label>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-muted">Custom image</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={onPick}
                disabled={uploading}
                className="text-sm"
                aria-label="Choose banner image"
              />
              {image && !removed && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setRemoved(true);
                    setError("");
                    setStatus("Custom image removed — the generated banner returns when you save.");
                  }}
                >
                  Remove image
                </Button>
              )}
              {removed && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setRemoved(false);
                    setStatus("Custom image restored.");
                  }}
                >
                  Undo remove
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setConfig({ ...DEFAULT_BANNER_CONFIG });
                  setRemoved(true);
                  setImage(null);
                  setStatus("Restored the automatic branded design.");
                }}
              >
                Restore automatic design
              </Button>
            </div>

            {image && !removed && (
              <div className="mt-3">
                <p className="text-xs font-semibold text-muted">Image crop anchor</p>
                <div className="mt-1 grid w-40 grid-cols-3 gap-1">
                  {POSITIONS.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      title={p.label}
                      aria-label={p.label}
                      onClick={() => set("objectPosition", p.value)}
                      className={`h-8 border ${
                        config.objectPosition === p.value
                          ? "border-accent bg-accent/20"
                          : "border-line hover:border-ink/40"
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            {uploading && (
              <p className="mt-2 text-sm font-semibold text-ink-2">Uploading…</p>
            )}
            {error && (
              <p role="alert" className="mt-2 text-sm font-semibold text-danger">
                {error}
              </p>
            )}
            {status && (
              <p role="status" className="mt-2 text-sm font-semibold text-success">
                {status}
              </p>
            )}
          </div>
        </div>

        {/* ---------------- Preview ---------------- */}
        <div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted">Live preview</p>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setMobilePreview(false)}
                className={`border px-2 py-1 text-xs font-semibold ${!mobilePreview ? "border-ink bg-ink text-canvas" : "border-line text-ink-2"}`}
              >
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setMobilePreview(true)}
                className={`border px-2 py-1 text-xs font-semibold ${mobilePreview ? "border-ink bg-ink text-canvas" : "border-line text-ink-2"}`}
              >
                Mobile
              </button>
            </div>
          </div>
          <div className={`mt-2 ${mobilePreview ? "mx-auto max-w-[320px]" : ""}`}>
            <div className="border border-line">
              <GeneratedBanner t={source} compact />
            </div>
            <p className="mt-1 text-[10px] text-muted">
              16:9 · rendered live · {mobilePreview ? "mobile" : "desktop"} layout
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
