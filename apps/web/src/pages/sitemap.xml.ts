// Sitemap for search engines (issue #96). A small endpoint of our own rather
// than Astro's sitemap integration: the site has three pages meant for
// search, so this avoids a new dependency and lockfile change. The built-site
// test fails if a new indexable page is missing from this list.
import type { APIRoute } from "astro";
import { links } from "../site/links.ts";

/** Pages meant for search. Leave out the 404 page and /email-confirmed (noindex). */
const SEARCH_PAGES = [links.home, links.privacy, links.deleteAccount];

export const GET: APIRoute = ({ site }) => {
  if (!site) throw new Error("Set `site` in astro.config.mjs: sitemap addresses need it.");
  const urls = SEARCH_PAGES.map((path) => new URL(path, site).href);
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((url) => `  <url><loc>${url}</loc></url>`),
    "</urlset>",
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
