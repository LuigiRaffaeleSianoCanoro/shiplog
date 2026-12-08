import type { Metadata } from "next";

/** Official marketing origin. Self-hosters override with SHIPLOG_PUBLIC_ORIGIN. Not the install-callback host. */
export const DEFAULT_MARKETING_ORIGIN = "https://shiplog.help";

const ORIGIN_RE = /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i;

/** Canonical origin for marketing metadata, the sitemap and robots. Invalid values fall back to shiplog.help. */
export function publicMarketingOrigin(): string {
  const raw = (process.env.SHIPLOG_PUBLIC_ORIGIN ?? "").trim().replace(/\/+$/, "");
  return ORIGIN_RE.test(raw) ? raw : DEFAULT_MARKETING_ORIGIN;
}

export const PUBLIC_SITEMAP_PATHS = ["/", "/setup", "/privacy"] as const;

export function canonicalUrl(origin: string, path: string): string {
  if (path === "/") return origin;
  return `${origin}${path.startsWith("/") ? path : `/${path}`}`;
}

export const HOME_TITLE = "Shiplog — your merges, written up";
export const SETUP_TITLE = "Connect your Cursor key — Shiplog";
export const PRIVACY_TITLE = "Privacy — Shiplog";
export const DASHBOARD_TITLE = "Dashboard — Shiplog";
export const NOT_FOUND_TITLE = "Page not found — Shiplog";

const LEDE_BASE = "Shiplog turns every merged pull request on Cursor Origin into a Keep a Changelog entry, and every release into human-readable notes.";

/**
 * Visible home lede. Cursor (the default) keeps the sentence the page has always shown.
 * Neon is operator test mode and never reads the installer's key, so that deploy must not claim it does.
 */
export function homeLede(provider: "cursor" | "neon"): string {
  if (provider === "neon") return `${LEDE_BASE} Shiplog charges nothing.`;
  return `${LEDE_BASE} Agents run on your own Cursor plan — no extra subscription.`;
}

export const SETUP_DESCRIPTION = "Install Shiplog on Cursor Origin or GitHub and connect a Cursor key if you want cloud agents. Shiplog charges nothing.";
export const PRIVACY_DESCRIPTION = "What Shiplog stores for an installation, how a connected Cursor API key is encrypted, and what is deleted on uninstall. Shiplog charges nothing.";
export const DASHBOARD_DESCRIPTION = "Recent jobs for your Shiplog installation. Open it from the link on your setup page. Sessions last 1 hour.";
export const NOT_FOUND_DESCRIPTION = "This address isn't a Shiplog page.";

export function publicPageMetadata(opts: {
  title: string;
  description: string;
  path: "/" | "/setup" | "/privacy" | "/dashboard";
  index?: boolean;
}): Metadata {
  const origin = publicMarketingOrigin();
  const url = canonicalUrl(origin, opts.path);
  const metadata: Metadata = {
    title: { absolute: opts.title },
    description: opts.description,
    alternates: { canonical: url },
    openGraph: { title: opts.title, description: opts.description, url, images: ["/og.png"] },
    twitter: { card: "summary_large_image", title: opts.title, description: opts.description, images: ["/og.png"] },
  };
  if (opts.index === false) metadata.robots = { index: false, follow: false };
  return metadata;
}

export function homeJsonLd(origin: string, provider: "cursor" | "neon") {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Shiplog",
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Web",
    url: origin,
    description: homeLede(provider),
    license: "https://www.apache.org/licenses/LICENSE-2.0",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  };
}

/** JSON-LD safe to drop into a script tag. `<` is escaped so the payload cannot close the tag. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
