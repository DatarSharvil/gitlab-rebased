import fs, { copyFile } from 'node:fs/promises';
import vue from '@astrojs/vue';
import { Resvg } from '@resvg/resvg-js';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import relativeLinks from 'astro-relative-links';
import satori from 'satori';
import sharp from 'sharp';
import svgLoader from 'vite-svg-loader';
import { publishedDataGate } from './src/node/published_data';

const buildAssetsDir = 'tmp/assets';
const publicDir = 'public';
// Subset of @gitlab/fonts GitLabSans.woff2, instanced at wght 900 and converted to TrueType.
// satori cannot read woff2, so the packaged font cannot be used directly.
const ogFontPath = './src/assets/fonts/GitLabSans-Black.ttf';

// https://astro.build/config
export default defineConfig({
  // Static output mode - no SSR, purely client-side rendered
  output: 'static',
  outDir: publicDir,
  publicDir: buildAssetsDir,
  integrations: [
    vue({}),
    // Each page imports these files and hands them whole to a client:only island, so whatever is
    // on disk is serialised into the published HTML. The CLI parses them on the way out; without
    // this nothing parses them on the way in.
    publishedDataGate(),
    {
      name: 'og-images',
      hooks: {
        'astro:build:done': async () => {
          const year = process.env.PUBLIC_GITLAB_YEAR;
          const username = process.env.PUBLIC_GITLAB_USERNAME;

          if (!year || !username) {
            throw new Error('Year or username is not set');
          }

          const fontData = await fs.readFile(ogFontPath);

          const svg = await satori(
            {
              type: 'div',
              key: 'og-image',
              props: {
                style: {
                  height: '100%',
                  width: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: '#ffffff',
                  fontWeight: 900,
                  backgroundImage: 'linear-gradient(45deg, rgba(102, 102, 196, 0.1) 0%, rgba(252, 109, 38, 0.1) 100%)',
                },
                children: [
                  {
                    type: 'div',
                    key: 'gitlab-title',
                    props: {
                      style: {
                        fontSize: '80px',
                        background: 'linear-gradient(45deg, #6666c4 0%, #fc6d26 100%)',
                        backgroundClip: 'text',
                        '-webkit-background-clip': 'text',
                        color: 'transparent',
                      },
                      children: 'GitLab',
                    },
                  },
                  {
                    type: 'div',
                    key: 'rebased-title',
                    props: {
                      style: {
                        fontSize: '120px',
                        background: 'linear-gradient(45deg, #6666c4 0%, #fc6d26 100%)',
                        backgroundClip: 'text',
                        '-webkit-background-clip': 'text',
                        color: 'transparent',
                        display: 'flex',
                        gap: '20px',
                        alignItems: 'center',
                      },
                      children: ['Rebased ', year],
                    },
                  },
                  {
                    type: 'div',
                    key: 'username',
                    props: {
                      style: {
                        fontSize: '40px',
                        marginTop: '20px',
                        opacity: 0.8,
                        color: '#666666',
                      },
                      children: `@${username}`,
                    },
                  },
                ],
              },
            },
            {
              width: 1200,
              height: 630,
              fonts: [
                {
                  name: 'GitLab Sans',
                  data: fontData,
                  weight: 900,
                  style: 'normal',
                },
              ],
            },
          );

          const resvg = new Resvg(svg);
          const pngData = resvg.render();
          const pngBuffer = pngData.asPng();

          // The OG image is a published artifact a fork owner cannot tell is missing, so a
          // failure here has to fail the build rather than leaving the page without one.
          await createDirectories();
          await Promise.all([handleOGImage(username, year, pngBuffer), handleFavicons()]);
        },
      },
    },
    relativeLinks(),
  ],
  vite: {
    assetsInclude: ['**/*.svg'],
    // @ts-expect-error - these plugins type against the top-level vite 8; astro 5 bundles vite 6. Delete when astro 7 lands.
    plugins: [svgLoader(), tailwindcss()],
    build: {
      emptyOutDir: true,
      // Performance optimizations
      target: 'esnext', // Modern browsers only - smaller bundles
      cssCodeSplit: true, // Split CSS per page
      sourcemap: false, // Disable sourcemaps in production
      minify: 'esbuild', // Fast minification
      rollupOptions: {
        output: {
          // Manual chunk splitting for better caching
          manualChunks: {
            // Vendor chunks - cached separately
            'vendor-vue': ['vue', 'pinia'],
            'vendor-charts': ['echarts', 'vue-echarts', 'apexcharts', 'vue3-apexcharts'],
            'vendor-animations': ['gsap', 'swiper'],
            'vendor-utils': ['countup.js'],
          },
        },
      },
    },
    // Optimize dependency pre-bundling
    optimizeDeps: {
      include: ['vue', 'pinia', 'echarts', 'apexcharts'],
    },
  },
  build: {
    format: 'file',
  },
});

const createDirectories = async () => {
  await Promise.all([fs.mkdir(buildAssetsDir, { recursive: true }), fs.mkdir(publicDir, { recursive: true })]);
};

const handleOGImage = async (username: string, year: string, pngBuffer: Buffer) => {
  console.log(`Generating rebased.png for ${username}/${year} in ${buildAssetsDir}/rebased.png`);
  await sharp(pngBuffer).resize(1200, 630).toFile(`${buildAssetsDir}/rebased.png`);
  await copyFile(`${buildAssetsDir}/rebased.png`, `${publicDir}/rebased.png`);
  console.log('✅ Rebased.png generated');
};

const handleFavicons = async () => {
  const faviconDir = './src/assets/favicons';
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
