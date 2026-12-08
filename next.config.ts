import type { NextConfig } from "next";
import { securityHeaders } from "./lib/security-headers";

const posthogHost = () => (process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com").replace(/\/+$/, "");

const config: NextConfig = {
  poweredByHeader: false,
  async rewrites() {
    const host = posthogHost();
    return [
      { source: "/ingest/static/:path*", destination: `${host}/static/:path*` },
      { source: "/ingest/:path*", destination: `${host}/:path*` },
      { source: "/llms-full.txt", destination: "/llms.txt" },
      { source: "/.well-known/llms.txt", destination: "/llms.txt" },
    ];
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders(process.env.NODE_ENV === "development") }];
  },
};

export default config;
