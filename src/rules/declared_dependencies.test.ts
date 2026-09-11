import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// `pnpm-workspace.yaml` turns `autoInstallPeers` off, so a peer reaches node_modules only because
// this manifest names it. Dropping one leaves the install green — a warning pnpm does not fail on,
// or nothing at all for an optional peer — and fails the build later, on an import inside the
// package that needed it. This counts the dependencies no file here reaches, so an addition fails
// here and gets ruled on in review.
const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = dirname(SRC);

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

const inScope = (path: string): boolean =>
  path.endsWith('.vue') ||
  path.endsWith('.astro') ||
  path.endsWith('.css') ||
  (path.endsWith('.ts') && !path.endsWith('.test.ts'));

const sources = (dir: string = SRC): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      return sources(path);
    }
    return inScope(path) ? [path] : [];
  });

// Everything here that can name a package: the CLI, the pages and components, the stylesheets, and
// the root configs, which reach a dependency no file under src/ mentions.
const scanned = (): string[] => [
  ...sources(),
  ...readdirSync(ROOT)
    .filter((entry) => entry.endsWith('.config.ts'))
    .map((entry) => join(ROOT, entry)),
];

// A static import, a re-export, a dynamic import and the CSS `@import` that reaches Tailwind.
const SPECIFIER = /\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g;
// How a stylesheet reaches a font file inside a package.
const CSS_URL = /\burl\(\s*['"]?([^'")]+)/g;

// `echarts/core` and `@gitlab/fonts/gitlab-sans/GitLabSans.woff2` are two of the names the manifest
// carries. A relative path is none, and neither is anything with a scheme: `node:fs`, a Vite
// virtual module, a font inlined as `data:`.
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
  const reached = new Set(scanned().flatMap((path) => packagesIn(readFileSync(path, 'utf8'))));

  return Object.keys(readManifest(ROOT, 'package.json').dependencies ?? {})
    .filter((name) => !reached.has(name))
    .sort();
};

describe('the dependency list', () => {
  it('names nothing this repo does not reach, beyond the peers it carries for a package that does', () => {
    expect(unreached()).toEqual(Object.keys(DECLARED_FOR).sort());
  });

  // A package stops asking for a peer, and the manifest is then carrying it for nothing. Read what
  // the installed package asks for rather than the manifest that was true when the line was written.
  it.each(Object.entries(DECLARED_FOR))('carries %s for %s, which peers on it', (peer, consumer) => {
    const dependencies = readManifest(ROOT, 'package.json').dependencies ?? {};

    expect(Object.keys(dependencies)).toContain(consumer);
    expect(Object.keys(readManifest(ROOT, 'node_modules', consumer, 'package.json').peerDependencies ?? {})).toContain(
      peer,
    );
  });

  it('read the CLI, the pages, the components, the stylesheets and the root configs to say so', () => {
    const read = scanned().map((path) => relative(ROOT, path));

    expect(read.length).toBeGreaterThan(100);
    expect(read).toContain(join('src', 'cli', 'main.ts'));
    expect(read).toContain(join('src', 'web', 'pages', 'index.astro'));
    expect(read).toContain(join('src', 'web', 'components', 'insights', 'ContributionHeatmap.vue'));
    expect(read).toContain(join('src', 'web', 'styles', 'fonts.css'));
    expect(read).toContain('astro.config.ts');
  });
});
