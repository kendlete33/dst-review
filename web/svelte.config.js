import adapter from '@sveltejs/adapter-vercel';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	kit: {
		adapter: adapter({ runtime: 'nodejs24.x' }),
		// hooks.server.ts enforces the same form-origin check with one exception:
		// the signed Twilio POST webhook, which has no browser Origin header.
		csrf: { trustedOrigins: ['*'] }
	}
};
export default config;
