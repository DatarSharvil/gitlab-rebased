import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { documents, ROOT } from './tree';

const DRIFTED = [
  'flowbite',
  'bootstrap',
  'chart.js',
  'd3',
  'vue-countup',
  'react',
  'svelte',
  'jest',
  'webpack',
  'vite-plugin-[\\w-]+',
];

/** `\b` after `d3` falls inside the declared `d3-force`, so both bounds are spelled by hand. */
const CLAIMED = new RegExp(`(?<![\\w.-])(${DRIFTED.join('|')})(?![\\w-])`, 'gi');

const declared = (): Set<string> => {
  const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

  return new Set(Object.keys({ ...manifest.dependencies, ...manifest.devDependencies }));
};

const claimsIn = (source: string): { line: number; name: string }[] =>
  source
    .split('\n')
    .flatMap((text, index) => [...text.matchAll(CLAIMED)].map(([, name]) => ({ line: index + 1, name })));

const undeclared = (): string[] => {
  const carried = declared();

  return documents().flatMap(({ name, source }) =>
    claimsIn(source)
      .filter((claim) => !carried.has(claim.name.toLowerCase()))
      .map((claim) => `${name}:${claim.line}: ${claim.name}`),
  );
};

describe('a library a document of this project names, of the names that have drifted', () => {
  it('is one package.json declares, so no reader goes looking for what was never installed', () => {
    expect(
      undeclared(),
      'A document claims a library this repository does not declare. Only names that have drifted or plausibly could are checked, not every word in backticks: either add the dependency or delete the claim.', // prettier-ignore
    ).toEqual([]);
  });

  it('was read off every document a person wrote here, against the whole manifest', () => {
    expect(documents().map(({ name }) => name)).toContain('doc/WebApp.md');
    expect(declared()).toContain('astro');
    expect(declared()).toContain('vitest');
  });

  describe('the detector, on both sides of the distinction', () => {
    it.each([
      ['a name in backticks', '- **Styling**: TailwindCSS, `Flowbite`', ['Flowbite']],
      ['one in prose, however it is capitalised', 'styled with Bootstrap', ['Bootstrap']],
      ['one whose own name carries a dot', 'charts are drawn with chart.js', ['chart.js']],
      ['a package that is a directory here instead', 'the vue-countup component', ['vue-countup']],
      ['a plugin matched by shape rather than by name', 'add vite-plugin-inspect', ['vite-plugin-inspect']],
      ['not a declared package the name is the head of', 'the layout uses d3-force', []],
      ['not a declared package the name is the tail of', 'islands are preact under the hood', []],
      ['not a longer word beginning with it', 'reactivity is Vue’s own', []],
      ['not a path or a heading that contains it', 'see `src/web/components/countup/`', []],
    ])('finds %s', (_case, line, expected) => {
      expect(claimsIn(line).map(({ name }) => name)).toEqual(expected);
    });
  });
});
