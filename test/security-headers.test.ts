import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "@/lib/security-headers";

describe("content security policy", () => {
  it("allows the prerendered bootstrap and same-origin forms, and does not force HTTPS", () => {
    const prod = contentSecurityPolicy(false);
    expect(prod).toContain("script-src 'self' 'unsafe-inline'");
    expect(prod).not.toContain("unsafe-eval");
    expect(prod).not.toContain("nonce-");
    expect(prod).toContain("form-action 'self'");
    expect(prod).toContain("frame-ancestors 'none'");
    expect(prod).toContain("connect-src 'self' https://us.i.posthog.com https://us.posthog.com");
    expect(prod).not.toContain("upgrade-insecure-requests");
    expect(prod).not.toContain("navigate-to");
    expect(prod).not.toContain("\n");
  });

  it("adds unsafe-eval only in development", () => {
    expect(contentSecurityPolicy(true)).toContain("'unsafe-eval'");
  });

  it("sends the other baseline headers", () => {
    const keys = securityHeaders(false).map((h) => h.key);
    expect(keys).toEqual([
      "Content-Security-Policy",
      "X-Content-Type-Options",
      "X-Frame-Options",
      "Referrer-Policy",
      "Permissions-Policy",
    ]);
    const xfo = securityHeaders(false).find((h) => h.key === "X-Frame-Options");
    expect(xfo?.value).toBe("DENY");
  });
});
