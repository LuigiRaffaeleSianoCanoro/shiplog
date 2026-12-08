import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="top">
      <Link href="/" className="brand"><img src="/logo.svg" alt="" width={28} height={28} />SHIPLOG</Link>
      <nav aria-label="Site">
        <Link href="/setup">Setup</Link>
        <Link href="/dashboard">Dashboard</Link>
        <Link href="/privacy">Privacy</Link>
        <a className="btn primary sm" href="/api/install/start">Install on Origin</a>
      </nav>
    </header>
  );
}
