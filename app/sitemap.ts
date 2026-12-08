import type { MetadataRoute } from "next";
import { PUBLIC_SITEMAP_PATHS, canonicalUrl, publicMarketingOrigin } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = publicMarketingOrigin();
  return PUBLIC_SITEMAP_PATHS.map((path) => ({
    url: canonicalUrl(origin, path),
    changeFrequency: path === "/" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : 0.6,
  }));
}
