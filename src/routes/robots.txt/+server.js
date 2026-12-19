export function GET({ url }) {
  return new Response(
    `User-agent: *\nAllow: /\nDisallow: /projects/timeblocker/api/\n\nSitemap: ${url.origin}/sitemap.xml\n`,
    { headers: { "Content-Type": "text/plain" } },
  );
}
