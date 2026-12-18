import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Self-hosted variable fonts (SIL OFL, sourced from Fontsource) — same
// families, weights and CSS variables as the previous next/font/google
// setup, but the build no longer needs network access to Google Fonts.
const inter = localFont({
  src: "../fonts/inter-latin-wght-normal.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-inter",
});
const notoBengali = localFont({
  src: "../fonts/noto-sans-bengali-bengali-wght-normal.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-bengali",
});
const displayLatin = localFont({
  src: "../fonts/big-shoulders-latin-wght-normal.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-display-latin",
});
const displayBengali = localFont({
  src: "../fonts/anek-bangla-bengali-wght-normal.woff2",
  weight: "100 800",
  style: "normal",
  variable: "--font-display-bengali",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://khelayon-web.vercel.app"),
  title: "Khelayon: Every Sport. Every Tournament. One Platform.",
  description:
    "Khelayon is a multi-sport tournament management and operations platform.",
  icons: {
    icon: [{ url: "/icon.png", sizes: "512x512", type: "image/png" }],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "Khelayon: Every Sport. Every Tournament. One Platform.",
    description:
      "Khelayon is a multi-sport tournament management and operations platform.",
    siteName: "Khelayon",
    images: [{ url: "/og-khelayon.png", width: 1200, height: 630 }],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Khelayon: Every Sport. Every Tournament. One Platform.",
    description:
      "Khelayon is a multi-sport tournament management and operations platform.",
    images: ["/og-khelayon.png"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${notoBengali.variable} ${displayLatin.variable} ${displayBengali.variable}`}
    >
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased">
        {children}
      </body>
    </html>
  );
}
