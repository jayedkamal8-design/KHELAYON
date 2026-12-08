import type { Metadata } from "next";
import {
  Anek_Bangla,
  Big_Shoulders_Display,
  Inter,
  Noto_Sans_Bengali,
} from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const notoBengali = Noto_Sans_Bengali({
  subsets: ["bengali"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-bengali",
});
const displayLatin = Big_Shoulders_Display({
  subsets: ["latin"],
  weight: ["700", "800", "900"],
  variable: "--font-display-latin",
});
const displayBengali = Anek_Bangla({
  subsets: ["bengali"],
  weight: ["600", "700", "800"],
  variable: "--font-display-bengali",
});

export const metadata: Metadata = {
  title: "Khelayon: Every Sport. Every Tournament. One Platform.",
  description:
    "Khelayon is a multi-sport tournament management and operations platform.",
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
