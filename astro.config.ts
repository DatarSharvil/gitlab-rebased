import fs, { copyFile } from 'node:fs/promises';
import vue from '@astrojs/vue';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import relativeLinks from 'astro-relative-links';
import { publishedDataGate } from './src/cli/published_data';
import { glUtilities } from './src/web/styles/glUtilities';

const buildAssetsDir = 'tmp/assets';
const publicDir = 'public';
const srcDir = './src/web';
const faviconDir = `${srcDir}/assets/favicons`;

export default defineConfig({
  output: 'static',
  // GitLab sets it in CI where Pages is on, and a crawler takes only an absolute preview image.
  site: process.env.CI_PAGES_URL,
  // Astro routes `<srcDir>/pages`, and its default `./src` holds the CLI too.
  srcDir,
  outDir: publicDir,
  publicDir: buildAssetsDir,
  integrations: [
    glUtilities(),
    vue({}),
    // Astro serialises whatever is on disk into the published HTML, so nothing else parses these on the way in.
    publishedDataGate(),
    {
      name: 'favicons',
      hooks: {
        'astro:build:done': async () => {
          await createDirectories();
          await handleFavicons();
        },
      },
    },
    relativeLinks(),
  ],
  vite: {
    assetsInclude: ['**/*.svg'],
    plugins: [tailwindcss()],
    build: {
      emptyOutDir: true,
      target: 'esnext',
      cssCodeSplit: true,
      sourcemap: false,
      minify: 'esbuild',
    },
    optimizeDeps: {
      include: ['vue', 'echarts'],
    },
  },
  build: {
    format: 'file',
  },
});

const createDirectories = async () => {
  await Promise.all([fs.mkdir(buildAssetsDir, { recursive: true }), fs.mkdir(publicDir, { recursive: true })]);
};

const handleFavicons = async () => {
  console.log(`Copying favicons from ${faviconDir} to ${buildAssetsDir}`);
  const faviconFiles = await fs.readdir(faviconDir);
  for (const faviconFile of faviconFiles) {
    await Promise.all([
      copyFile(`${faviconDir}/${faviconFile}`, `${buildAssetsDir}/${faviconFile}`),
      copyFile(`${faviconDir}/${faviconFile}`, `${publicDir}/${faviconFile}`),
    ]);
  }
  console.log('✅ Favicons copied to public/');
};
