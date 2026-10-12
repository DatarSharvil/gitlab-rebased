import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { importsOf, packageOf, ROOT, sourcesOf } from './tree';

const DECLARED_FOR: Record<string, string> = {
  '@gitlab/svgs': '@gitlab/ui',
  graphql: 'graphql-request',
  'tippy.js': 'vue3-calendar-heatmap',
};

interface Manifest {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

const readManifest = (...path: string[]): Manifest => JSON.parse(readFileSync(join(...path), 'utf8'));

// How a stylesheet reaches a font file inside a package.
const CSS_URL = /\burl\(\s*['"]?([^'")]+)/g;

const packagesIn = (source: string): (string | undefined)[] =>
  [
    ...importsOf(source).map(({ specifier }) => specifier),
    ...[...source.matchAll(CSS_URL)].map(([, address]) => address),
  ].map(packageOf);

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
      'pnpm-workspace.yaml turns autoInstallPeers off, so a peer reaches node_modules only because this manifest names it: dropping one leaves the install green and fails the build later, inside the package that needed it.',
    ).toEqual(Object.keys(DECLARED_FOR).sort());
  });

  it.each(Object.entries(DECLARED_FOR))('carries %s for %s, which peers on it', (peer, consumer) => {
    const dependencies = readManifest(ROOT, 'package.json').dependencies ?? {};

    expect(Object.keys(dependencies)).toContain(consumer);
    expect(Object.keys(readManifest(ROOT, 'node_modules', consumer, 'package.json').peerDependencies ?? {})).toContain(
      peer,
    );
  });
});
