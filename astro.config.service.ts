import node from '@astrojs/node';
import vue from '@astrojs/vue';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import { config } from 'dotenv';
import svgLoader from 'vite-svg-loader';

config({ quiet: true });

export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  srcDir: './src/service',
  outDir: 'tmp/service',
  // Astro's default publicDir is `./public`, which here is the fork's build output.
  publicDir: './src/web/assets/favicons',
  integrations: [vue({})],
  security: { checkOrigin: false },
  logger: { entrypoint: './src/service/logging/astroLog.ts' },
  vite: {
    assetsInclude: ['**/*.svg'],
    plugins: [svgLoader(), tailwindcss()],
  },
});
