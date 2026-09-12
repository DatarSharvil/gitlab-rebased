import { dirname, join } from 'node:path/posix';
import { describe, expect, it } from 'vitest';
import { filesOf, partOf, SPLIT } from './tree';

// An import crossing between the parts of `src/` names its target on the `~/` alias, so moving the
// file that holds it changes nothing; one to a neighbour in the same part stays relative. Left
// unenforced the convention rots quietly: a relative path across the tree resolves, nothing
// complains, and the layout stops being cheap to rearrange. Like the rules beside it this counts
// the sites that exist rather than judging a new one, so an addition fails here and is ruled on in
// review. Which part a file is in is `tree`'s answer, not one this spells out again.

/** A static import, a re-export and a dynamic import, spelled relatively: an alias is not one, and neither is a package. */
const RELATIVE = /\b(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g;

/** What a relative specifier names, as a path from the root: `..` resolved and any Vite query dropped. */
const targetOf = (from: string, specifier: string): string => join(dirname(from), specifier.split(/[?#]/)[0]);

/**
 * The specifiers in one file that leave the part it is in. A target in no part is not one of them:
 * that is how a file names an asset, or something the build wrote.
 */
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

/**
 * A line for a case below, assembled rather than written out. A specifier spelled literally here is
 * one the rule reads as this file's own, resolved from `src/rules/` and not from the file the case
 * names — the cases would be cases against themselves. Interpolating the specifier is what stops
 * the regex matching the source text; `verdicts_and_logs` assembles its log calls for the reason.
 */
const line = (before: string, to: string, close = ';'): string => `${before}'${to}'${close}`;

describe('an import that crosses between parts of the tree', () => {
  it('names its target on the alias, so moving the file that holds it changes nothing', () => {
    const crossed = ruledOn().flatMap(({ name, source }) =>
      crossings(name, source).map((specifier) => `${name} → ${specifier}`),
    );

    expect(crossed).toEqual([]);
  });

  // The rule above passes on a walk that read nothing, and on one that read every file and found no
  // relative import in any of them. This says what it read and that it saw what it is ruling on.
  //
  // What it cannot see: a specifier assembled rather than written, and a part of the split holding
  // no file at all, which the pin below would read as a part with nothing wrong in it. What it sees
  // that was never an import: a specifier spelled out in a string, which is why the cases at the
  // bottom are assembled and why a rule beside this one has to be too.
  it('read every part of the tree, and the relative imports the parts hold', () => {
    const read = ruledOn();
    const names = read.map(({ name }) => name);

    expect(names.length).toBeGreaterThan(200);
    expect(SPLIT.filter((part) => !names.some((name) => partOf(name) === part))).toEqual([]);
    // The rules are thirteen tests and one module, so leaving the tests out would leave the part the
    // convention was last spelled in ruled on by a single file.
    expect(names).toContain('src/rules/module_placement.test.ts');
    // A root config is in no part, so it has none to cross out of and none of its paths are ruled on.
    expect(names).not.toContain('astro.config.ts');
    expect(read.flatMap(({ source }) => [...source.matchAll(RELATIVE)]).length).toBeGreaterThan(400);
  });

  // The rule above passes on an empty list, so a detector that matches nothing is green forever.
  // These are the spellings the tree uses on both sides of the convention: what may stay relative,
  // and what an addition would have to spell on the alias instead.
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

  // What makes the assembly above load-bearing rather than a style. Written out, each case would be
  // read as an import this file holds, from `src/rules/` rather than from the file it names: today
  // they land outside `src/` and are dropped, but only because both files named are three deep and
  // this one is two. A shallower case would resolve into a part and fail the rule at the top, for a
  // crossing nobody wrote. This fails here first, and says which line did it.
  it('holds one import of its own for the rule to find, and none its cases spell', () => {
    const self = ruledOn().find(({ name }) => name === SELF);

    expect(self).toBeDefined();
    expect([...(self?.source ?? '').matchAll(RELATIVE)].map(([, specifier]) => specifier)).toEqual(['./tree']);
  });
});
