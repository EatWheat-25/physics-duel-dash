import type { MetadataRoute } from "next";
import { searchListings } from "@/lib/data";
import { getOpenDemands } from "@/lib/demands";
import { getMarketBoard } from "@/lib/market";
import { SITE_URL } from "@/lib/site";

// The list of public pages Google should know about: every product, seller,
// market price page and open demand, plus the fixed pages.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [listings, demands, market] = await Promise.all([
    searchListings(),
    getOpenDemands(),
    getMarketBoard(),
  ]);

  const fixed: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/search`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/demands`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/market`, changeFrequency: "daily", priority: 0.7 },
    { url: `${SITE_URL}/about`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${SITE_URL}/faq`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${SITE_URL}/contact`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.2 },
  ];

  const products: MetadataRoute.Sitemap = listings.map((listing) => ({
    url: `${SITE_URL}/listing/${listing.slug}`,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const companies: MetadataRoute.Sitemap = [...new Set(listings.map((l) => l.company.slug))].map(
    (slug) => ({ url: `${SITE_URL}/company/${slug}`, changeFrequency: "weekly", priority: 0.6 }),
  );

  const prices: MetadataRoute.Sitemap = market.map((row) => ({
    url: `${SITE_URL}/market/${row.cas}`,
    changeFrequency: "daily",
    priority: 0.6,
  }));

  const openDemands: MetadataRoute.Sitemap = demands.map((demand) => ({
    url: `${SITE_URL}/demands/${demand.id}`,
    lastModified: new Date(demand.createdAt),
    changeFrequency: "daily",
    priority: 0.5,
  }));

  return [...fixed, ...products, ...companies, ...prices, ...openDemands];
}
