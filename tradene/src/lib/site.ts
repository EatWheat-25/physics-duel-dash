// The site's public address, used in share previews, the sitemap and robots.txt.
//
// On Vercel this is the production domain, picked up automatically: today
// tradene2-ilm2.vercel.app, and tradene.pk once that domain is added as the
// production domain. NEXT_PUBLIC_SITE_URL overrides it if ever needed.
function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}

export const SITE_URL = siteUrl();

export const SITE_NAME = "Tradene";
