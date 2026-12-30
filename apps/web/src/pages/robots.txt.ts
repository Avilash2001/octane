// robots.txt (issue #96): allow everything, and point crawlers at the sitemap.
// The site's address comes from `site` in astro.config.mjs, as in sitemap.xml.ts.
import type { APIRoute } from "astro";

export const GET: APIRoute = ({ site }) => {
  if (!site) throw new Error("Set `site` in astro.config.mjs: the sitemap address needs it.");
  const body = ["User-agent: *", "Allow: /", "", `Sitemap: ${new URL("/sitemap.xml", site).href}`, ""].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
