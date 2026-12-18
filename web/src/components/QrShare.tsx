"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/**
 * Shareable QR code + link tools for a published tournament. The QR encodes
 * the public tournament URL, so it stays valid for as long as the slug does.
 * Includes Download QR, Copy Link and one-tap sharing to WhatsApp/Facebook.
 */
export function QrShare({
  path,
  title,
  fileSlug,
}: {
  /** In-app path of the public page, e.g. /t/world-cup */
  path: string;
  title: string;
  /** Safe name for the downloaded file. */
  fileSlug: string;
}) {
  const [url, setUrl] = useState("");
  const [png, setPng] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const full = `${window.location.origin}${path}`;
    let cancelled = false;
    QRCode.toDataURL(full, {
      width: 512,
      margin: 2,
      color: { dark: "#14181a", light: "#ffffff" },
      errorCorrectionLevel: "M",
    })
      .then((dataUrl) => {
        if (!cancelled) {
          setUrl(full);
          setPng(dataUrl);
        }
      })
      .catch(() => {
        // QR generation failed — the copy/share buttons still work.
        if (!cancelled) setUrl(full);
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable (older browsers) — nothing else to do.
    }
  }

  const shareText = encodeURIComponent(`${title} — ${url}`);

  return (
    <div className="flex flex-wrap items-start gap-6">
      <div>
        {png ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={png}
            alt={`QR code linking to ${title}`}
            className="h-44 w-44 border border-line bg-white p-2"
          />
        ) : (
          <div
            aria-hidden
            className="h-44 w-44 animate-pulse border border-line bg-canvas"
          />
        )}
        {png && (
          <a
            href={png}
            download={`khelayon-${fileSlug}-qr.png`}
            className="mt-2 block text-center text-xs font-semibold uppercase tracking-widest text-ink underline"
          >
            Download QR
          </a>
        )}
      </div>

      <div className="flex min-w-56 flex-1 flex-col gap-2">
        <p className="text-sm text-ink-2">
          Share the tournament page — anyone with this link or QR code can view
          it and register.
        </p>
        <p className="break-all border border-line bg-canvas px-3 py-2 text-xs text-muted">
          {url || "…"}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={copyLink}
            disabled={!url}
            className="border border-ink/20 px-3 py-1.5 text-xs font-semibold uppercase tracking-widest transition-colors hover:bg-canvas disabled:text-muted"
          >
            {copied ? "Link copied!" : "Copy link"}
          </button>
          <a
            href={`https://wa.me/?text=${shareText}`}
            target="_blank"
            rel="noopener noreferrer"
            className="border border-ink/20 px-3 py-1.5 text-xs font-semibold uppercase tracking-widest transition-colors hover:bg-canvas"
          >
            WhatsApp
          </a>
          <a
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="border border-ink/20 px-3 py-1.5 text-xs font-semibold uppercase tracking-widest transition-colors hover:bg-canvas"
          >
            Facebook
          </a>
        </div>
      </div>
    </div>
  );
}
