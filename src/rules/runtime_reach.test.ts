import { readFileSync } from 'node:fs';
import { join as onDisk } from 'node:path';
import { dirname, join } from 'node:path/posix';
import { describe, expect, it } from 'vitest';
import {
  builtinOf,
  importsOf,
  packageOf,
  partOf,
  ROOT,
  reachedFrom,
  type SourceFile,
  scripts,
  sourcesOf,
} from './tree';

/** The door into the core: a caller that is not the command line comes through here. */
const ENTRY = 'src/cli/gather.ts';

/** Where the two halves meet, whether or not anything in the CLI reaches a module there. */
const SHARED = 'src/shared';

/** The project `compile:cli` typechecks, and the script that has to run it. */
const PROJECT = 'src/cli/tsconfig.json';
const COMPILE = 'compile:cli';

/** Where the gate's steps are, `pnpm verify` being the wrapper that runs them. */
const GATE = 'scripts/verify.ts';

/** A `fetch` client and a validator: neither reaches for a runtime, so both run wherever the core does. */
const PORTABLE_PACKAGES = ['graphql-request', 'zod'];

/** The service's islands, which a browser loads: the half of `src/service/` that is not node's. */
const ISLANDS = 'src/service';

/** What an island may bind, beyond the portable two: the framework that renders it, and the icon sprite it draws. */
const ISLAND_PACKAGES = [...PORTABLE_PACKAGES, 'vue', '@gitlab/svgs'];

const boundIn = ({ source }: SourceFile): string[] =>
  importsOf(source)
    .filter(({ typeOnly }) => !typeOnly)
    .map(({ specifier }) => specifier);

const ruledOn = (): readonly SourceFile[] => {
  const core = reachedFrom([ENTRY]);
  const reached = new Set(core.map(({ name }) => name));

  return [...core, ...sourcesOf('compiled').filter(({ name }) => partOf(name) === SHARED && !reached.has(name))];
};

/** Every module a browser loads to render the service's islands, through however many it takes. */
const islandFiles = (): readonly SourceFile[] =>
  reachedFrom(
    sourcesOf('browser')
      .map(({ name }) => name)
      .filter((name) => name.startsWith(`${ISLANDS}/`) && name.endsWith('.vue')),
  );

const builtinsReached = (files: readonly SourceFile[]): string[] =>
  files.flatMap((file) =>
    boundIn(file)
      .map(builtinOf)
      .filter((builtin): builtin is string => builtin !== undefined)
      .map((builtin) => `${file.name} → ${builtin}`),
  );

const packagesReached = (files: readonly SourceFile[]): string[] =>
  [...new Set(files.flatMap((file) => boundIn(file).map(packageOf)))]
    .filter((name): name is string => name !== undefined)
    .sort();

describe('the gather core and the shared modules', () => {
  it('bind no node builtin, so the same code runs on a command line, in a browser and on a server', () => {
    expect(ruledOn().length).toBeGreaterThan(40);
    expect(
      builtinsReached(ruledOn()),
      'the same gather runs on a command line, in a browser and on a server: a node builtin here is a module two of the three cannot load.',
    ).toEqual([]);
  });

  it('bind only packages every runtime has, so a node-only one fails here and is ruled on in review', () => {
    expect(packagesReached(ruledOn())).toEqual([...PORTABLE_PACKAGES].sort());
  });

  it.each([
    ['node’s async context', 'src/cli/async_scope.ts', 'node:async_hooks'],
    ['the .env the site is built from', 'src/cli/dot_env.ts', 'node:fs/promises'],
    ['the command line’s own parser', 'src/cli/command_line.ts', 'commander'],
  ])('leave %s to the command line, in %s', (_case, name, specifier) => {
    const file = sourcesOf('cli').find((found) => found.name === name);

    expect(file === undefined ? [`${name} has moved`] : boundIn(file)).toContain(specifier);
  });
});

describe('the service islands a browser loads', () => {
  it('bind no node builtin, an island being loaded where there is no node to bind one from', () => {
    expect(islandFiles().length).toBeGreaterThan(40);
    expect(
      builtinsReached(islandFiles()),
      'an island reaching a node builtin is a page a browser cannot load: take the value type-only, or move it.',
    ).toEqual([]);
  });

  // `pg` would arrive here as a package rather than a builtin, so the list is what keeps the store out.
  it('bind only packages a browser has, so the store and the command line stay out of reach', () => {
    expect(
      packagesReached(islandFiles()),
      'an island may bind the framework that renders it, the icon sprite and the two the gather core does: anything else names a runtime a browser is not.',
    ).toEqual([...ISLAND_PACKAGES].sort());
  });

  it('reach neither the store nor a run of one, both of which are the server\u2019s alone', () => {
    const serverOnly = islandFiles()
      .map(({ name }) => name)
      .filter((name) => /serving\/store|running\//.test(name));

    expect(serverOnly).toEqual([]);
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

describe('the project the DOM-free typecheck runs over', () => {
  it('covers every module the rules above read, so a DOM global in one fails to compile', () => {
    const uncovered = ruledOn()
      .map(({ name }) => name)
      .filter((name) => !includedPaths().some((path) => name.startsWith(path)));

    expect(uncovered).toEqual([]);
  });

  it('names no DOM library, which is the whole of what makes that true', () => {
    expect((project().compilerOptions?.lib ?? []).filter((lib) => /dom/i.test(lib))).toEqual([]);
  });

  it('is the one `pnpm verify` typechecks', () => {
    expect(scripts()[COMPILE]).toContain(PROJECT);
    expect(scripts().verify).toContain(GATE);
    expect(readFileSync(onDisk(ROOT, GATE), 'utf8')).toContain(COMPILE);
  });
});
