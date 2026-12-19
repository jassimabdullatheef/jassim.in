import { error } from "@sveltejs/kit";
import { loadPosts } from "$lib/utils/posts.js";

// The post itself is rendered by the terminal layout; this only makes sure
// unknown slugs answer with a real 404.
export function load({ params }) {
  if (!loadPosts().some((p) => p.slug === params.slug)) {
    error(404, "Post not found");
  }
  return {};
}
