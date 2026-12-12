import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/api";

// Read when asked for, not baked at build time: the build has no STOREFRONT_URL.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/account/"] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
