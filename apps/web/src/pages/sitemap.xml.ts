import type { APIRoute } from "astro";

export const prerender = true;

// The Journal has its own sitemap. The old /blog/ pages are redirects.
const routes = ["/", "/about/", "/projects/", "/resume/"];
const xmlEscape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;");

export const GET: APIRoute = ({ site }) => {
  if (!site) throw new Error("The Astro site URL is required for canonical sitemap links");
  const entries = routes.map(path => `  <url><loc>${xmlEscape(new URL(path, site).href)}</loc></url>`);
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    "</urlset>",
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
