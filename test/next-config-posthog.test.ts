import { describe, expect, it } from "vitest";
import config from "../next.config";

describe("next.config PostHog proxy", () => {
  it("rewrites /ingest to the configured PostHog host", async () => {
    process.env.NEXT_PUBLIC_POSTHOG_HOST = "https://us.i.posthog.com";
    const rewrites = await config.rewrites!();
    const list = Array.isArray(rewrites) ? rewrites : rewrites.beforeFiles ?? [];
    expect(list).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source: "/ingest/static/:path*", destination: "https://us.i.posthog.com/static/:path*" }),
        expect.objectContaining({ source: "/ingest/:path*", destination: "https://us.i.posthog.com/:path*" }),
        expect.objectContaining({ source: "/llms-full.txt", destination: "/llms.txt" }),
        expect.objectContaining({ source: "/.well-known/llms.txt", destination: "/llms.txt" }),
      ]),
    );
  });

  it("sends a CSP and the baseline security headers", async () => {
    const headers = await config.headers!();
    const list = headers.flatMap((group) => group.headers);
    const csp = list.find((h) => h.key === "Content-Security-Policy")?.value ?? "";
    expect(csp).toContain("form-action 'self'");
    expect(csp).not.toContain("upgrade-insecure-requests");
    expect(list.map((h) => h.key)).toEqual(expect.arrayContaining([
      "X-Content-Type-Options",
      "X-Frame-Options",
      "Referrer-Policy",
      "Permissions-Policy",
    ]));
  });
});
