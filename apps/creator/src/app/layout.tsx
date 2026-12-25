import type { Metadata } from "next";
import localFont from "next/font/local";
import { cn } from "@swistory/ui/lib/utils";
import "./globals.css";

// The theme reads these two variables (packages/ui/styles/theme.css). The files are in the repo
// (packages/ui/fonts), so a build fetches nothing. Each is one variable file for every weight.
const baloo = localFont({
  src: "../../../../packages/ui/fonts/baloo-2-latin-wght-normal.woff2",
  weight: "400 800",
  style: "normal",
  variable: "--font-baloo",
  display: "swap",
});

const nunito = localFont({
  src: "../../../../packages/ui/fonts/nunito-latin-wght-normal.woff2",
  weight: "200 1000",
  style: "normal",
  variable: "--font-nunito",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "swiStories",
    template: "%s · swiStories",
  },
  description:
    "Bible stories and character-building stories with pictures, read-along narration and video. You check every page before your child sees it.",
  // Only the landing page is for search engines, and it says so itself.
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={cn(baloo.variable, nunito.variable)}>
      <body className="min-h-screen bg-swi-ground font-sans text-swi-ink antialiased">{children}</body>
    </html>
  );
}
