import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Search engines may read every public page. Private pages (account, messages,
// admin) need a sign-in anyway; listing them here keeps them out of results.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/account", "/admin", "/messages", "/settings", "/sign-in", "/demands/new"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
