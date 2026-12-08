import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: { absolute: "Changelog not found — Shiplog" },
  description: "No public changelog is published at this address.",
  robots: { index: false, follow: false },
};

export default function ChangelogNotFound() {
  return (
    <>
      <header className="ch-header">
        <Link href="/" className="ch-brand">
          <img src="/brand/logo-mono-white.svg" alt="" width={22} height={22} />
          Shiplog
        </Link>
      </header>
      <main className="ch-wrap">
        <h1 className="ch-title">Changelog not found</h1>
        <p className="ch-sub">Nothing is published at this address. The install may be disconnected, or the name may be wrong.</p>
        <p className="ch-sub"><Link href="/">Back to Shiplog</Link></p>
      </main>
    </>
  );
}
