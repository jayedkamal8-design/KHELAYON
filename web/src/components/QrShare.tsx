"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { publicTournamentUrl } from "@/lib/publicUrl";

/**
 * Shareable QR code + link tools for a published tournament.
 *
 * The destination is built through publicTournamentUrl(), which refuses null,
 * empty, malformed or internal paths — if no valid public URL exists the
 * component shows a clear error state instead of generating a QR code.
 * The QR encodes the canonical public page, so it stays valid while the
 * tournament's web address does. Includes Download QR (high-resolution PNG),
 * Copy Link and one-tap sharing to WhatsApp/Facebook.
 */
export function QrShare({
  slug,
  title,
}: {
  /** The tournament's public web address (slug), e.g. "world-cup". */
  slug: string | null | undefined;
  title: string;
}) {
  const [url, setUrl] = useState("");
  const [png, setPng] = useState("");
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // Validate before touching the QR library: a null or malformed slug must
    // never end up inside a QR code or a share link.
    Promise.resolve()
      .then(() => publicTournamentUrl(window.location.origin, slug))
      .then((full) => {
        if (!full) {
          if (!cancelled) setFailed(true);
          return;
        }
        if (!cancelled) setUrl(full);
        return QRCode.toDataURL(full, {
          width: 1024,
          margin: 3,
          color: { dark: "#14181a", light: "#ffffff" },
          errorCorrectionLevel: "M",
        }).then((dataUrl) => {
          if (!cancelled) setPng(dataUrl);
        });
      })
      .catch((err) => {
        // QR encoding failed — the URL is valid, so copy/share still work.
        console.error("QR generation failed:", err);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (failed) {
    return (
      <p role="alert" className="border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
        A shareable link could not be generated for this tournament — the web
        address is missing or invalid. Open the tournament settings and set a
        valid web address, then try again.
      </p>
    );
  }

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
            download={`khelayon-${slug}-qr.png`}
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
