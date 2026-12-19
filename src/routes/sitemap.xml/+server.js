import { loadPosts } from "$lib/utils/posts.js";

const SECTIONS = [
  "/",
  "/about",
  "/projects",
  "/projects/timeblocker",
  "/projects/scale_pro",
  "/blog",
  "/library",
  "/music",
  "/photography",
];

export function GET({ url }) {
  const entries = SECTIONS.map((path) => ({ path, lastmod: null }));
  for (const post of loadPosts()) {
    const date = post.frontmatter.date ? new Date(post.frontmatter.date) : null;
    entries.push({
      path: "/blog/" + post.slug,
      lastmod:
        date && !isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : null,
    });
  }

  const body =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    entries
      .map(
        (e) =>
          `  <url><loc>${url.origin}${encodeURI(e.path)}</loc>` +
          (e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : "") +
          "</url>",
      )
      .join("\n") +
    "\n</urlset>\n";

  return new Response(body, {
    headers: {
      "Content-Type": "application/xml",
      "Cache-Control": "max-age=0, s-maxage=3600",
    },
  });
}
