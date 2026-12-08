import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "./(site)/SiteHeader";
import { NOT_FOUND_DESCRIPTION, NOT_FOUND_TITLE } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: NOT_FOUND_TITLE },
  description: NOT_FOUND_DESCRIPTION,
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="wrap page" style={{ maxWidth: 820 }}>
        <h1>Page not <span className="accent">found</span></h1>
        <p>This address isn&apos;t a Shiplog page.</p>
        <p><Link className="btn primary" href="/">Back to the home page</Link></p>
      </main>
    </>
  );
}
