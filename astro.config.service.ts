import { createHash } from 'node:crypto';
import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import node from '@astrojs/node';
import vue from '@astrojs/vue';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import { config } from 'dotenv';
import svgLoader from 'vite-svg-loader';
import { PUBLISH_LIMIT_BYTES } from './src/service/writing/admitting';
import { glUtilities } from './src/web/styles/glUtilities';

config({ quiet: true });

const JITLESS_ZOD = './src/service/jitlessZod.ts';

const INLINE_SCRIPT = /<script\b[^>]*\bis:inline\b[^>]*>([\s\S]*?)<\/script>/g;

const SCRIPT_WITH_VARS = /<script\b[^>]*\bdefine:vars\b/;

/** Astro hashes the scripts it bundles, and leaves an `is:inline` one as it was written, braces and all. */
const inlineScriptHashes = (): `sha256-${string}`[] =>
  globSync('src/{web,service}/**/*.astro').flatMap((file) => {
    const source = readFileSync(file, 'utf8');

    // `define:vars` is the one attribute that makes Astro write a script's text per render.
    if (SCRIPT_WITH_VARS.test(source)) {
      throw new Error(`${file}: a script with define:vars has no text to hash, so the policy would refuse it`);
    }
    return [...source.matchAll(INLINE_SCRIPT)].map(
      ([, body]) => `sha256-${createHash('sha256').update(body).digest('base64')}` as const,
    );
  });

export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone', bodySizeLimit: PUBLISH_LIMIT_BYTES }),
  srcDir: './src/service',
  outDir: 'tmp/service',
  // Astro's default publicDir is `./public`, which here is the fork's build output.
  publicDir: './src/web/assets/favicons',
  integrations: [glUtilities(), vue({})],
  security: {
    checkOrigin: false,
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self'",
        "connect-src 'self'",
        "frame-ancestors 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "object-src 'none'",
      ],
      scriptDirective: { hashes: inlineScriptHashes() },
      // ECharts positions its tooltips with a style attribute.
      styleDirective: { resources: [{ resource: "'unsafe-inline'", kind: 'attribute' }] },
    },
  },
  logger: { entrypoint: './src/service/logging/astroLog.ts' },
  vite: {
    assetsInclude: ['**/*.svg'],
    plugins: [svgLoader(), tailwindcss()],
    // An ES module runs what it imports before its own body, so zod is configured before any schema is built.
    resolve: { alias: [{ find: /^zod$/, replacement: fileURLToPath(new URL(JITLESS_ZOD, import.meta.url)) }] },
  },
});
