/**
 * Response headers for every route.
 *
 * The install flows are top-level navigations (a link to /api/install/start or
 * /api/github/install/start, then a redirect to cursor.com or github.com, then
 * back to the callback registered on SHIPLOG_INSTALL_ORIGIN). Content-Security-Policy
 * does not govern those navigations. form-action is 'self' because the only HTML
 * form posts to /api/batch/flush, which redirects to a same-origin path.
 *
 * No nonce: Next.js can only stamp a nonce on dynamically rendered pages, and the
 * marketing pages are prerendered. 'unsafe-inline' lets the prerendered bootstrap
 * and the home JSON-LD run.
 *
 * No upgrade-insecure-requests: the Playwright server is http://127.0.0.1, and that
 * directive would send it to https and fail the suite. Vercel sends HSTS itself.
 */
export function contentSecurityPolicy(isDev: boolean): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self' https://us.i.posthog.com https://us.posthog.com",
    "worker-src 'self' blob:",
    "media-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function securityHeaders(isDev: boolean): { key: string; value: string }[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(isDev) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  ];
}
