import adapter from "@sveltejs/adapter-vercel";

import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";

/** @type {import('@sveltejs/kit').Config} */
const config = {
  kit: {
    // Deployed on Vercel. The adapter is named explicitly (rather than
    // adapter-auto) so its version, and the Node versions it supports, are
    // pinned in package.json instead of being picked at build time.
    adapter: adapter({
      maxDuration: 60,
    }),
  },
  preprocess: [vitePreprocess()],
};

export default config;
