import { config } from 'dotenv';
import { defineConfig } from 'vitest/config';

config({ quiet: true });

export default defineConfig({
  // Astro turns this on for its own Vite config; Vitest runs its own, and leaves it off.
  resolve: { tsconfigPaths: true },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: ['node_modules', 'dist', 'public', 'tmp', '.astro'],
    coverage: {
      reporter: ['text', 'cobertura'],
      reportsDirectory: 'tmp/coverage',
      // The v8 provider measures only what a test happened to load.
      include: ['src/**/*.ts', 'astro.config.ts'],
      exclude: [
        'src/cli/testing/**',
        'src/service/testing/**',
        'src/web/testing/**',
        'src/**/*_double.ts',
        'src/cli/fixtures/builders.ts',
        'src/cli/fixtures/world.ts',
        'src/**/*.stories.ts',
      ],
      thresholds: {
        statements: 83,
        branches: 80,
        functions: 86,
        lines: 83,
      },
    },
  },
});
