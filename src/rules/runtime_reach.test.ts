import { existsSync, readFileSync, statSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { join as onDisk } from 'node:path';
import { dirname, join } from 'node:path/posix';
import { describe, expect, it } from 'vitest';
import { partOf, ROOT, sourcesOf } from './tree';

// The gather core is what a `gather()` call runs, and the same code has to run on a command line,
// in a browser and on a server. A `node:` builtin is a runtime two of the three do not have, and a
// package that resolves only under node is that defect one level out. The shared modules are ruled
// on beside the core because both halves reach them, and the compiler only ever saw the ones the
// CLI imports — a shared module nothing in the CLI reaches was checked in neither direction.
//
// A DOM global is the mirror image, and the compiler is what rules that half out: `compile:cli`
// typechecks both the core and the shared modules under a `lib` with no DOM in it. The second
// suite here is what keeps it doing so, because widening that `lib` removes the check silently.
//
// What the walk cannot see: a specifier assembled rather than written, which drops that edge and
// every module only it reaches. What it sees that was never a binding: a specifier spelled out in
// a comment, and a clause of nothing but inline types, which it counts — the strict side of a
// distinction TypeScript leaves to a compiler flag this repo does not set.

/** The door into the core: a caller that is not the command line comes through here. */
const ENTRY = 'src/cli/gather.ts';

/** Where the two halves meet, whether or not anything in the CLI reaches a module there. */
const SHARED = 'src/shared';

/** The project `compile:cli` typechecks, and the script that has to run it. */
const PROJECT = 'src/cli/tsconfig.json';
const COMPILE = 'compile:cli';

/** A `fetch` client and a validator: neither reaches for a runtime, so both run wherever the core does. */
const PORTABLE_PACKAGES = ['graphql-request', 'zod'];

/** Both spellings of every builtin: biome only warns on a bare `fs`, and `biome check` exits zero on a warning. */
const BUILTINS = new Set(builtinModules.flatMap((name) => [name, `node:${name}`]));

/**
 * A specifier bound when the module runs: a value import, a re-export, a dynamic import, or a bare
 * one taken for its side effects. `import type` and `export type` are erased before anything runs,
 * so a module reached only that way is not in the core, and a builtin it names reaches no bundle.
 */
const FROM = /\b(?:import|export)\b([^'"]*?)\bfrom\s*['"]([^'"]+)['"]/g;
const DYNAMIC = /\bimport\s*\(\s*['"]([^'"]+)['"]/g;
const SIDE_EFFECT = /(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g;

const typeOnly = (clause: string): boolean => /^\s*type\b/.test(clause);

const boundIn = (source: string): string[] => [
  ...[...source.matchAll(FROM)].filter(([, clause]) => !typeOnly(clause)).map(([, , specifier]) => specifier),
  ...[...source.matchAll(DYNAMIC)].map(([, specifier]) => specifier),
  ...[...source.matchAll(SIDE_EFFECT)].map(([, specifier]) => specifier),
];

/** What a specifier names of the builtins, on either spelling and whichever submodule it reaches into. */
const builtinIn = (specifier: string): string | undefined =>
  [specifier, specifier.split('/')[0]].find((name) => BUILTINS.has(name));

/** `graphql-request` and `echarts/core` are package names; a builtin is not one, and neither is a path. */
const packageIn = (specifier: string): string | undefined => {
  if (/^[./~]/.test(specifier) || builtinIn(specifier) !== undefined) return undefined;

  const parts = specifier.split('/');

  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
};

const SOURCES = new Map(sourcesOf('compiled').map(({ name, source }) => [name, source]));

/** A module of ours, on the alias or relative; `undefined` for a package or a builtin. */
const moduleIn = (from: string, specifier: string): string | undefined => {
  const path = specifier.split(/[?#]/)[0];
  if (!/^[./~]/.test(path)) return undefined;

  const base = path.startsWith('~/') ? join('src', path.slice(2)) : join(dirname(from), path);
  const found = [base, `${base}.ts`].find((candidate) => {
    const file = onDisk(ROOT, candidate);
    return existsSync(file) && statSync(file).isFile();
  });

  // A specifier that resolves to nothing would otherwise drop an edge, and every module past it.
  if (found === undefined) throw new Error(`${from} names ${specifier}, which is no file`);
  return found;
};

/** Every module the entry runs, through however many other modules it takes to get there. */
const coreFiles = (): Map<string, string> => {
  const reached = new Map<string, string>();
  const walk = (name: string): void => {
    const source = SOURCES.get(name);

    if (reached.has(name)) return;
    if (source === undefined) throw new Error(`${name} is not a compiled source file`);
    reached.set(name, source);

    for (const specifier of boundIn(source)) {
      const target = moduleIn(name, specifier);
      if (target !== undefined) walk(target);
    }
  };

  walk(ENTRY);
  return reached;
};

const sharedFiles = (): Map<string, string> => new Map([...SOURCES].filter(([name]) => partOf(name) === SHARED));

const ruledOn = (): Map<string, string> => new Map([...coreFiles(), ...sharedFiles()]);

const builtinsReached = (files: Map<string, string>): string[] =>
  [...files].flatMap(([name, source]) =>
    boundIn(source)
      .map(builtinIn)
      .filter((builtin): builtin is string => builtin !== undefined)
      .map((builtin) => `${name} → ${builtin}`),
  );

const packagesReached = (files: Map<string, string>): string[] =>
  [
    ...new Set(
      [...files.values()].flatMap((source) =>
        boundIn(source)
          .map(packageIn)
          .filter((name): name is string => name !== undefined),
      ),
    ),
  ].sort();

describe('the gather core and the shared modules', () => {
  it('bind no node builtin, so the same code runs on a command line, in a browser and on a server', () => {
    expect(builtinsReached(ruledOn())).toEqual([]);
  });

  it('bind only packages every runtime has, so a node-only one fails here and is ruled on in review', () => {
    expect(packagesReached(ruledOn())).toEqual([...PORTABLE_PACKAGES].sort());
  });

  // Both rules above pass on a walk that read nothing, and the second on one that found no package
  // at all. This says the walk is the whole graph: the entry, the modules it reaches through the
  // processors, and the shared half whether or not the CLI imports any of it.
  it('were walked from the entry outwards to say so', () => {
    const core = coreFiles();

    expect(core.size).toBeGreaterThan(40);
    expect([...core.keys()]).toContain(ENTRY);
    expect([...core.keys()]).toContain('src/cli/etl_processor.ts');
    expect([...core.keys()]).toContain('src/cli/network_graph/network_graph_etl.ts');
    expect(sharedFiles().size).toBeGreaterThan(4);
    expect(packagesReached(ruledOn()).length).toBeGreaterThan(0);
  });

  // A core that stopped doing the work reads as portable too. These are the modules the work was
  // moved into, each still reaching what the core may not, so the two rules above are about a
  // division of labour rather than about labour nobody does.
  it.each([
    ['node’s async context', 'src/cli/async_scope.ts', 'node:async_hooks'],
    ['the .env the site is built from', 'src/cli/dot_env.ts', 'node:fs/promises'],
    ['the command line’s own parser', 'src/cli/command_line.ts', 'commander'],
  ])('leave %s to the command line, in %s', (_case, name, specifier) => {
    expect(boundIn(SOURCES.get(name) ?? '')).toContain(specifier);
  });

  // The rules above pass on a detector that matches nothing. These are the spellings the tree uses
  // on both sides of the distinction, assembled rather than written, or each would read as an
  // import this file holds.
  const spelling = (clause: string, to: string) => `import ${clause} from '${to}';`;

  it.each([
    ['a value taken off a builtin', spelling('{ readFile }', 'node:fs/promises'), ['node:fs/promises']],
    ['one reached without the node: prefix', spelling('{ readFile }', 'fs/promises'), ['fs/promises']],
    ['one taken through a namespace', spelling('path', 'node:path'), ['node:path']],
    ['a type taken off one, which is erased', spelling('type { Stats }', 'node:fs'), []],
    ['a value beside a type in one clause', spelling('{ type Sink, toMemory }', '~/cli/sink'), ['~/cli/sink']],
    ['a clause of nothing but inline types, counted anyway', spelling('{ type Sink }', '~/cli/sink'), ['~/cli/sink']], // prettier-ignore
    ['a type-only re-export', `export ${spelling('type { Sink }', '~/cli/sink').slice(7)}`, []],
    ['a package', spelling('{ z }', 'zod'), ['zod']],
    ['a module of our own', spelling('{ gather }', '~/cli/gather'), ['~/cli/gather']],
    ['a specifier named outside any import', `const where = 'node:fs';`, []],
  ])('finds %s', (_case, line, expected) => {
    expect(boundIn(line)).toEqual(expected);
  });

  it.each([
    ['a builtin', 'node:async_hooks', 'node:async_hooks'],
    ['a submodule node names in its own list', 'node:fs/promises', 'node:fs/promises'],
    ['a submodule that list has never held', 'node:fs/whatever', 'node:fs'],
    ['one without the prefix', 'fs', 'fs'],
    ['a package that is not one', 'graphql-request', undefined],
    ['a scoped package', '@gitlab/fonts', undefined],
  ])('reads the builtin in %s', (_case, specifier, expected) => {
    expect(builtinIn(specifier)).toBe(expected);
  });

  it.each([
    ['a package', 'graphql-request', 'graphql-request'],
    ['a deep import of one', 'echarts/core', 'echarts'],
    ['a scoped one', '@gitlab/fonts/gitlab-sans/GitLabSans.woff2', '@gitlab/fonts'],
    ['a builtin, which is no package', 'node:fs', undefined],
    ['a path, which is no package', '~/shared/capabilities', undefined],
  ])('reads the package in %s', (_case, specifier, expected) => {
    expect(packageIn(specifier)).toBe(expected);
  });
});

interface Project {
  include?: string[];
  compilerOptions?: { lib?: string[] };
}

// The project carries comments, and the whole of what this reads is why its `lib` is what it is.
const withoutComments = (jsonc: string): string =>
  jsonc
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('//'))
    .join('\n');

const project = (): Project => JSON.parse(withoutComments(readFileSync(onDisk(ROOT, PROJECT), 'utf8')));

/** What each `include` pattern covers, as a path from the repository root. */
const includedPaths = (): string[] =>
  // Slash-terminated, or a sibling directory whose name merely starts the same reads as covered.
  (project().include ?? []).map((pattern) => `${join(dirname(PROJECT), pattern.replace(/\/?\*.*$/, ''))}/`);

const scripts = (): Record<string, string> =>
  JSON.parse(readFileSync(onDisk(ROOT, 'package.json'), 'utf8')).scripts ?? {};

// The suite above rules on what a module imports. Nothing there looks for a DOM global, and nothing
// needs to: the compiler fails on one, under this project and under no other.
describe('the project the DOM-free typecheck runs over', () => {
  it('covers every module the rules above read, so a DOM global in one fails to compile', () => {
    const uncovered = [...ruledOn().keys()].filter((name) => !includedPaths().some((path) => name.startsWith(path)));

    expect(uncovered).toEqual([]);
  });

  it('names no DOM library, which is the whole of what makes that true', () => {
    expect((project().compilerOptions?.lib ?? []).filter((lib) => /dom/i.test(lib))).toEqual([]);
  });

  // A project nothing typechecks rules on nothing, and both rules above read as met.
  it('is the one `pnpm verify` typechecks', () => {
    expect(scripts()[COMPILE]).toContain(PROJECT);
    expect(scripts().verify).toContain(COMPILE);
  });
});
