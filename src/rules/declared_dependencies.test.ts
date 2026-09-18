import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, sourcesOf } from './tree';

const DECLARED_FOR: Record<string, string> = {
  'd3-force': 'v-network-graph',
  graphql: 'graphql-request',
  'tippy.js': 'vue3-calendar-heatmap',
};

interface Manifest {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

const readManifest = (...path: string[]): Manifest => JSON.parse(readFileSync(join(...path), 'utf8'));

// A static import, a re-export, a dynamic import and the CSS `@import` that reaches Tailwind.
const SPECIFIER = /\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g;
// How a stylesheet reaches a font file inside a package.
const CSS_URL = /\burl\(\s*['"]?([^'")]+)/g;

const packageOf = (specifier: string): string | null => {
  if (/^[./~]/.test(specifier) || specifier.includes(':')) return null;

  const parts = specifier.split('/');

  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
};

const packagesIn = (source: string): string[] =>
  [SPECIFIER, CSS_URL]
    .flatMap((pattern) => [...source.matchAll(pattern)].map(([, specifier]) => packageOf(specifier)))
    .filter((name): name is string => name !== null);

const unreached = (): string[] => {
  const reached = new Set(sourcesOf('compiled').flatMap(({ source }) => packagesIn(source)));

  return Object.keys(readManifest(ROOT, 'package.json').dependencies ?? {})
    .filter((name) => !reached.has(name))
    .sort();
};

describe('the dependency list', () => {
  it('names nothing this repo does not reach, beyond the peers it carries for a package that does', () => {
    expect(
      unreached(),
      'pnpm-workspace.yaml turns autoInstallPeers off, so a peer reaches node_modules only because this manifest names it: dropping one leaves the install green and fails the build later, inside the package that needed it.', // prettier-ignore
    ).toEqual(Object.keys(DECLARED_FOR).sort());
  });

  it.each(Object.entries(DECLARED_FOR))('carries %s for %s, which peers on it', (peer, consumer) => {
    const dependencies = readManifest(ROOT, 'package.json').dependencies ?? {};

    expect(Object.keys(dependencies)).toContain(consumer);
    expect(Object.keys(readManifest(ROOT, 'node_modules', consumer, 'package.json').peerDependencies ?? {})).toContain(
      peer,
    );
  });

  it('read the CLI, the pages, the components, the stylesheets and the root configs to say so', () => {
    const read = sourcesOf('compiled').map(({ name }) => name);

    expect(read.length).toBeGreaterThan(100);
    expect(read).toContain('src/cli/main.ts');
    expect(read).toContain('src/web/pages/index.astro');
    expect(read).toContain('src/web/overview/ContributionHeatmap.vue');
    expect(read).toContain('src/web/styles/fonts.css');
    expect(read).toContain('astro.config.ts');
  });
});
