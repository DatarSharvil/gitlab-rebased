import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: ['node_modules', 'dist', 'public', 'tmp', '.astro'],
    coverage: {
      reporter: ['text', 'cobertura'],
      reportsDirectory: 'tmp/coverage',
      thresholds: {
        statements: 88,
        branches: 82,
        functions: 89,
        lines: 88,
      },
    },
  },
});
