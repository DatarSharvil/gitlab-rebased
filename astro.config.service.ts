import node from '@astrojs/node';
import vue from '@astrojs/vue';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import svgLoader from 'vite-svg-loader';

// The service, which renders a report at a URL. A config of its own because a fork publishes to
// GitLab Pages, which runs nothing: `pnpm astro:build` reaches none of this.
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  // `src/web/pages/` is the fork's six routes, prerendered. Routing them here would serve the fork
  // owner's report to whoever asked for anyone, so the service routes a directory of its own.
  srcDir: './src/service',
  outDir: 'tmp/service',
  // Astro's default is `./public`, which here is the fork's build output: left unset, the service
  // would serve a whole second site out of it. The favicons alone, and from the source rather than
  // from `tmp/assets/`, which holds them only where a fork build already ran in the same tree — and
  // holds the preview image beside them, which is drawn with that build's own subject in it.
  publicDir: './src/web/assets/favicons',
  integrations: [vue({})],
  vite: {
    assetsInclude: ['**/*.svg'],
    plugins: [svgLoader(), tailwindcss()],
  },
});
