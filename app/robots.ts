import type { MetadataRoute } from "next";
import { publicMarketingOrigin } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/*/.git", "/*/.env", "/*/wp-", "/*.php"],
    },
    sitemap: `${publicMarketingOrigin()}/sitemap.xml`,
  };
}
