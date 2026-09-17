import { defineConfig } from 'vitest/config';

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
      // Without this the v8 provider measures only what a test happened to load, so a module
      // nothing imports is absent from the report rather than counted as uncovered.
      include: ['src/**/*.ts', 'astro.config.ts'],
      // Doubles and builders are covered by construction: every case a test adds covers itself.
      // A double named for what it stands in for is matched by the suffix, wherever it sits.
      // fixtures/generate.ts is a CLI that ships fixture data, so it stays in the denominator.
      exclude: [
        'src/cli/testing/**',
        'src/service/testing/**',
        'src/web/testing/**',
        'src/**/*_double.ts',
        'src/cli/fixtures/builders.ts',
        'src/cli/fixtures/world.ts',
      ],
      thresholds: {
        statements: 76,
        branches: 72,
        functions: 80,
        lines: 77,
      },
    },
  },
});
