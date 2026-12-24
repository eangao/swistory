import type { Metadata } from "next";
import { Baloo_2, Nunito } from "next/font/google";
import { cn } from "@swistory/ui/lib/utils";
import "./globals.css";

// The theme reads these two variables (packages/ui/styles/theme.css).
const baloo = Baloo_2({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-baloo",
  display: "swap",
});

const nunito = Nunito({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-nunito",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "swiStory",
    template: "%s · swiStory",
  },
  description:
    "Bible stories and character-building stories with pictures, read-along narration and video. You check every page before your child sees it.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={cn(baloo.variable, nunito.variable)}>
      <body className="min-h-screen bg-swi-ground font-sans text-swi-ink antialiased">{children}</body>
    </html>
  );
}
