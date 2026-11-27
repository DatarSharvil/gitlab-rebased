import { fileURLToPath } from 'node:url';
import type { StorybookConfig } from '@storybook/vue3-vite';
import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { mergeConfig } from 'vite';
import { writeGlUtilities } from '../src/web/styles/glUtilities.ts';

const config: StorybookConfig = {
  framework: { name: '@storybook/vue3-vite', options: { docgen: 'vue-component-meta' } },
  stories: [
    { directory: '../src/web/index', files: '**/*.stories.ts' },
    { directory: '../src/web/dashboard', files: '*.stories.ts' },
    { directory: '../src/web/sideQuest', files: '**/*.stories.ts' },
    { directory: '../src/web/components', files: '*.stories.ts', titlePrefix: 'Components' },
    { directory: '../src/web/components/rebased', files: '*.stories.ts', titlePrefix: 'Components' },
    { directory: '../src/service/index', files: 'FullJourney.stories.ts', titlePrefix: 'Build Log' },
    { directory: '../src/service', files: '**/!(FullJourney).stories.ts', titlePrefix: 'Service' },
  ],
  core: { disableTelemetry: true },
  viteFinal: async (vite) => {
    await writeGlUtilities();
    // The fork's Astro build writes the published site to public/, which Vite would otherwise copy in.
    return mergeConfig(vite, {
      publicDir: false,
      resolve: {
        alias: {
          '~': fileURLToPath(new URL('../src', import.meta.url)),
          'astro:transitions/client': fileURLToPath(new URL('./transitionsClient.ts', import.meta.url)),
        },
      },
      plugins: [vue(), tailwindcss()],
    });
  },
};

export default config;
