import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

// GitHub Pages project sites are served from /<repo>, so every internal link
// and data fetch must go through `base`. The workflow sets BASE_PATH.
const base = process.env.BASE_PATH ?? '';

/** @type {import('@sveltejs/kit').Config} */
export default {
	preprocess: vitePreprocess(),
	kit: {
		adapter: adapter({
			pages: 'build',
			assets: 'build',
			fallback: '404.html',
			// Both hosts compress on the fly, so precompressed copies would only
			// add build time and deploy size.
			precompress: false
		}),
		paths: { base },
		prerender: { handleHttpError: 'fail' }
	}
};
