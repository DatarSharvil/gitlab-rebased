import { dirname, join } from 'node:path/posix';
import { describe, expect, it } from 'vitest';
import { filesOf, partOf, SPLIT } from './tree';

/** Spelled relatively: an alias is not one, and neither is a package. */
const RELATIVE = /\b(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g;

const targetOf = (from: string, specifier: string): string => join(dirname(from), specifier.split(/[?#]/)[0]);

// A target in no part is not a crossing: that is how a file names an asset, or something the build wrote.
const crossings = (from: string, source: string): string[] =>
  [...source.matchAll(RELATIVE)]
    .map(([, specifier]) => specifier)
    .filter((specifier) => {
      const there = partOf(targetOf(from, specifier));

      return there !== undefined && there !== partOf(from);
    });

/** Every file that is in a part, tests included, which leaves out the root configs: they are in none. */
const ruledOn = () => filesOf('compiled').filter(({ name }) => partOf(name) !== undefined);

/** Two real files for the cases below to resolve against, three deep and three deep. */
const FIGURE = 'src/web/figures/people.ts';
const GENERATE = 'src/cli/fixtures/generate.ts';

/** This file, which is in a part and is read by the rule like any other. */
const SELF = 'src/rules/crossing_imports.test.ts';

// Interpolating the specifier is what stops the regex reading these cases as this file's own imports.
const line = (before: string, to: string, close = ';'): string => `${before}'${to}'${close}`;

describe('an import that crosses between parts of the tree', () => {
  it('names its target on the alias, so moving the file that holds it changes nothing', () => {
    const crossed = ruledOn().flatMap(({ name, source }) =>
      crossings(name, source).map((specifier) => `${name} → ${specifier}`),
    );

    expect(
      crossed,
      'a relative path across the parts of src/ resolves and nothing complains, so the layout stops being cheap to rearrange. Name the target on the ~/ alias.', // prettier-ignore
    ).toEqual([]);
  });

  it('read every part of the tree, and the relative imports the parts hold', () => {
    const read = ruledOn();
    const names = read.map(({ name }) => name);

    expect(names.length).toBeGreaterThan(200);
    expect(SPLIT.filter((part) => !names.some((name) => partOf(name) === part))).toEqual([]);
    expect(names).toContain('src/rules/module_placement.test.ts');
    // A root config is in no part, so it has none to cross out of and none of its paths are ruled on.
    expect(names).not.toContain('astro.config.ts');
    expect(read.flatMap(({ source }) => [...source.matchAll(RELATIVE)]).length).toBeGreaterThan(400);
  });

  it.each([
    ['a neighbour', FIGURE, line('import { activity } from ', './activity'), []],
    ['one deeper in the same part', FIGURE, line('import Chart from ', '../components/Chart.vue'), []],
    ['an asset with a Vite query on it', FIGURE, line('import icon from ', '../assets/icons/mr.svg?raw'), []],
    ['the part next door', FIGURE, line('import { capable } from ', '../../shared/capabilities'), ['../../shared/capabilities']], // prettier-ignore
    ['the other half', FIGURE, line('import type { Published } from ', '../../cli/published_data'), ['../../cli/published_data']], // prettier-ignore
    ['a re-export across', FIGURE, line('export { isPerson } from ', '../../shared/capabilities'), ['../../shared/capabilities']], // prettier-ignore
    ['a dynamic import across', FIGURE, line('const { capable } = await import(', '../../shared/capabilities', ');'), ['../../shared/capabilities']], // prettier-ignore
    ['the same target on the alias', FIGURE, line('import type { Published } from ', '~/cli/published_data'), []], // prettier-ignore
    ['a package, which is in no part', FIGURE, line('import { ref } from ', 'vue'), []],
    ['a path named outside an import', FIGURE, line('const owner = ', '../../cli/published_data'), []],
    ['one leaving `src/` for what the build writes', GENERATE, line('import data from ', '../../../tmp/published/user.json'), []], // prettier-ignore
  ])('finds %s', (_case, from, spelling, expected) => {
    expect(crossings(from, spelling)).toEqual(expected);
  });

  it('holds one import of its own for the rule to find, and none its cases spell', () => {
    const self = ruledOn().find(({ name }) => name === SELF);

    expect(self).toBeDefined();
    expect([...(self?.source ?? '').matchAll(RELATIVE)].map(([, specifier]) => specifier)).toEqual(['./tree']);
  });
});
