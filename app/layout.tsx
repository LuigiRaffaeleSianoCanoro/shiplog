import type { Metadata } from "next";
import { Manrope, Oswald } from "next/font/google";
import { HOME_TITLE, homeLede, publicMarketingOrigin } from "@/lib/site";
import { env } from "@/lib/env";
import "./globals.css";

const display = Oswald({ subsets: ["latin"], weight: ["700"], variable: "--font-display" });
const manrope = Manrope({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-manrope" });

const description = homeLede(env.llmProvider);

export const metadata: Metadata = {
  metadataBase: new URL(publicMarketingOrigin()),
  title: { absolute: HOME_TITLE },
  description,
  openGraph: { title: HOME_TITLE, description, images: ["/og.png"] },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
};
export const viewport = { themeColor: "#13235A" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${manrope.variable}`}>
      <body>{children}</body>
    </html>
  );
}
