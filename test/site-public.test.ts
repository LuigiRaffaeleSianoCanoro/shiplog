import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_MARKETING_ORIGIN,
  HOME_TITLE,
  canonicalUrl,
  homeJsonLd,
  homeLede,
  jsonLdScript,
  publicMarketingOrigin,
  publicPageMetadata,
} from "@/lib/site";

const ROOT = join(import.meta.dirname, "..");
const savedPublic = process.env.SHIPLOG_PUBLIC_ORIGIN;
const savedProvider = process.env.SHIPLOG_LLM_PROVIDER;

afterEach(() => {
  if (savedPublic === undefined) delete process.env.SHIPLOG_PUBLIC_ORIGIN;
  else process.env.SHIPLOG_PUBLIC_ORIGIN = savedPublic;
  if (savedProvider === undefined) delete process.env.SHIPLOG_LLM_PROVIDER;
  else process.env.SHIPLOG_LLM_PROVIDER = savedProvider;
});

describe("marketing origin", () => {
  it("defaults to shiplog.help and ignores the install-callback host", () => {
    delete process.env.SHIPLOG_PUBLIC_ORIGIN;
    process.env.SHIPLOG_INSTALL_ORIGIN = "https://shiplog-luigi-canoros-projects.vercel.app";
    expect(publicMarketingOrigin()).toBe(DEFAULT_MARKETING_ORIGIN);
    delete process.env.SHIPLOG_INSTALL_ORIGIN;
  });

  it("accepts an https override and rejects anything else", () => {
    process.env.SHIPLOG_PUBLIC_ORIGIN = "https://shiplog.example/";
    expect(publicMarketingOrigin()).toBe("https://shiplog.example");
    process.env.SHIPLOG_PUBLIC_ORIGIN = "http://shiplog.example";
    expect(publicMarketingOrigin()).toBe(DEFAULT_MARKETING_ORIGIN);
    process.env.SHIPLOG_PUBLIC_ORIGIN = "https://shiplog.help/setup";
    expect(publicMarketingOrigin()).toBe(DEFAULT_MARKETING_ORIGIN);
  });

  it("builds canonicals without a trailing slash on the home URL", () => {
    expect(canonicalUrl("https://shiplog.help", "/")).toBe("https://shiplog.help");
    expect(canonicalUrl("https://shiplog.help", "/privacy")).toBe("https://shiplog.help/privacy");
  });
});

describe("home copy", () => {
  it("keeps the Cursor-plan sentence by default", () => {
    expect(homeLede("cursor")).toContain("Agents run on your own Cursor plan — no extra subscription.");
  });

  it("does not claim that sentence in neon test mode", () => {
    const text = homeLede("neon");
    expect(text).toContain("Shiplog charges nothing.");
    expect(text).not.toContain("Agents run on your own Cursor plan");
  });
});

describe("json-ld", () => {
  it("offers a zero price and cannot break out of a script tag", () => {
    const ld = homeJsonLd("https://shiplog.help", "cursor");
    expect(ld.offers).toEqual({ "@type": "Offer", price: "0", priceCurrency: "USD" });
    expect(ld.license).toContain("apache.org/licenses/LICENSE-2.0");
    const script = jsonLdScript({ x: "</script><script>alert(1)</script>" });
    expect(script).not.toContain("</script>");
    expect(script).toContain("\\u003c");
  });
});

describe("per-page metadata", () => {
  it("sets an absolute title and a shiplog.help canonical", () => {
    delete process.env.SHIPLOG_PUBLIC_ORIGIN;
    const meta = publicPageMetadata({ title: "Privacy — Shiplog", description: "Stored data.", path: "/privacy" });
    expect(meta.title).toEqual({ absolute: "Privacy — Shiplog" });
    expect(meta.alternates).toEqual({ canonical: "https://shiplog.help/privacy" });
    expect(meta.robots).toBeUndefined();
  });

  it("noindexes the dashboard", () => {
    const meta = publicPageMetadata({ title: "Dashboard — Shiplog", description: "Jobs.", path: "/dashboard", index: false });
    expect(meta.robots).toEqual({ index: false, follow: false });
  });
});

describe("sitemap and robots", () => {
  it("lists the three public routes and points robots at the sitemap", async () => {
    delete process.env.SHIPLOG_PUBLIC_ORIGIN;
    vi.resetModules();
    const { default: sitemap } = await import("@/app/sitemap");
    const { default: robots } = await import("@/app/robots");
    expect(sitemap().map((entry) => entry.url)).toEqual([
      "https://shiplog.help",
      "https://shiplog.help/setup",
      "https://shiplog.help/privacy",
    ]);
    expect(robots().sitemap).toBe("https://shiplog.help/sitemap.xml");
  });
});

describe("llms.txt", () => {
  const text = readFileSync(join(ROOT, "public/llms.txt"), "utf8");

  it("states price, license, independence, and the repo in plain text", () => {
    expect(text).toContain("Shiplog charges nothing");
    expect(text).toContain("Apache-2.0");
    expect(text).toContain("Not affiliated with Cursor.");
    expect(text).toContain("https://github.com/LuigiRaffaeleSianoCanoro/shiplog");
    expect(text).toContain("https://shiplog.help/privacy");
    expect(text).toContain("operator test mode");
    expect(text).not.toMatch(/sk_live|AKIA|postgres:\/\/|service_role|BEGIN PRIVATE KEY/);
  });
});

describe("server HTML", () => {
  it("renders the home lede, a setup link, json-ld, and no still image", async () => {
    vi.resetModules();
    delete process.env.SHIPLOG_LLM_PROVIDER;
    const { default: Home } = await import("@/app/(site)/page");
    const html = renderToStaticMarkup(createElement(Home));
    expect(html).toContain("Your merges");
    expect(html).toContain("Agents run on your own Cursor plan");
    expect(html).toContain('href="/setup"');
    expect(html).not.toContain('href="/dashboard"');
    expect(html).toContain("application/ld+json");
    expect(html).toContain("mascot-loop.webp");
    expect(html).not.toContain("mascot-still");
    expect(html).toContain("<h2");
    expect(html).not.toContain("<h3");
    expect(html).toContain('aria-label="How it works"');
  });

  it("renders the neon lede when the provider is neon", async () => {
    vi.resetModules();
    process.env.SHIPLOG_LLM_PROVIDER = "neon";
    const { default: Home } = await import("@/app/(site)/page");
    const html = renderToStaticMarkup(createElement(Home));
    expect(html).toContain("Shiplog charges nothing.");
    expect(html).not.toContain("Agents run on your own Cursor plan");
  });

  it("prerenders the mascot loop only", async () => {
    const { Mascot } = await import("@/app/(site)/Mascot");
    const html = renderToStaticMarkup(createElement(Mascot));
    expect(html).toContain("/brand/mascot-loop.webp");
    expect(html).not.toContain("mascot-still");
    expect(html.toLowerCase()).toContain('fetchpriority="low"');
  });

  it("renders the branded 404 with a link home", async () => {
    const { default: NotFound } = await import("@/app/not-found");
    const html = renderToStaticMarkup(createElement(NotFound));
    expect(html).toContain("Page not");
    expect(html).toContain('href="/"');
    expect(html).toContain("SHIPLOG");
    expect(html).toContain("<main");
  });
});

describe("suspense boundary", () => {
  it("keeps the header outside the PostHog search-params suspense", () => {
    const layout = readFileSync(join(ROOT, "app/(site)/layout.tsx"), "utf8");
    const provider = readFileSync(join(ROOT, "app/posthog-provider.tsx"), "utf8");
    expect(layout).not.toContain("Suspense");
    expect(layout).toContain("<SiteHeader />");
    expect(provider).toContain("<Suspense fallback={null}>");
    const suspenseAt = provider.indexOf("<Suspense");
    const pageviewAt = provider.indexOf("<PostHogPageView />");
    const childrenAt = provider.lastIndexOf("{children}");
    expect(suspenseAt).toBeGreaterThan(-1);
    expect(pageviewAt).toBeGreaterThan(suspenseAt);
    expect(childrenAt).toBeGreaterThan(pageviewAt);
  });
});

describe("titles", () => {
  it("keeps the home title", () => {
    expect(HOME_TITLE).toBe("Shiplog — your merges, written up");
  });
});
