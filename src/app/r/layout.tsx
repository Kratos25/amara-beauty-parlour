import type { Metadata } from "next";
import { Noto_Sans_Devanagari } from "next/font/google";

// Hindi & Marathi letters (the site's main fonts are Latin-only).
const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600"],
  variable: "--font-deva",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Your feedback · Amara Beauty Parlour",
  // Personal links: never indexed, and never leaked to other sites.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function RewardLinkLayout({ children }: { children: React.ReactNode }) {
  return <div className={devanagari.variable}>{children}</div>;
}
