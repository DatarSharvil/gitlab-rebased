import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: ['node_modules', 'dist', 'public', 'tmp', '.astro'],
    coverage: {
      reporter: ['text', 'cobertura'],
      reportsDirectory: 'tmp/coverage',
      // Without this the v8 provider measures only what a test happened to load, so a module
      // nothing imports is absent from the report rather than counted as uncovered.
      include: ['src/**/*.ts', 'astro.config.ts'],
      // Doubles and builders are covered by construction: every case a test adds covers itself.
      // fixtures/generate.ts is a CLI that ships fixture data, so it stays in the denominator.
      exclude: ['src/node/testing/**', 'src/node/fixtures/builders.ts', 'src/node/fixtures/world.ts'],
      thresholds: {
        statements: 72,
        branches: 66,
        functions: 75,
        lines: 72,
      },
    },
  },
});
