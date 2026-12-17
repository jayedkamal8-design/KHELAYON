"use client";

import { useState } from "react";

/**
 * Share button for public tournament pages: native share sheet where
 * available (phones), clipboard copy elsewhere.
 */
export function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = window.location.href;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // User dismissed the share sheet — nothing to do.
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      className="border border-line px-3 py-1.5 text-xs font-semibold uppercase tracking-widest text-muted transition-colors hover:bg-surface hover:text-ink"
    >
      {copied ? "Link copied!" : "Share"}
    </button>
  );
}
