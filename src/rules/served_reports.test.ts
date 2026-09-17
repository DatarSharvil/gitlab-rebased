import { dirname, join } from 'node:path/posix';
import { describe, expect, it } from 'vitest';
import { type SourceFile, sourcesOf } from './tree';

// `narrowed` takes the private records out of a report, and `src/service/reports.ts` is where that
// happens. These rules keep it the one way in: a route that read a report for itself would hold
// the whole of one, and so would a route that reached a component reading its own — the navbar
// profile does, and would put the fork owner's name and face on a stranger's page.

const SERVICE = 'src/service';
const ROUTES = `${SERVICE}/pages`;

/** The one module that answers for a subject, and so the only one that may read a report off disk. */
const STORE = `${SERVICE}/reports.ts`;

/**
 * The layout reads one too, where it is handed none — which is the fork build, whose six pages
 * render the report on its own disk. A route here hands it one, and the rule below says so.
 */
const LAYOUT = 'src/web/layouts/Layout.astro';

/** Taking the reader is what lets a file read a report off the disk; the module that exports it is not one. */
const TAKES_THE_READER = /\bimport\s*\{[^}]*\breadPublishedData\b[^}]*\}\s*from/;
const NARROWS = /\bnarrowed\s*\(/;

/** The subject named on the preview card is the report's or the run's, and only one of them travels. */
const THE_RUNS_SUBJECT = /PUBLIC_GITLAB_USERNAME/;

/**
 * Anything the build was told rather than the request. Vite inlines it, so a route rendering one
 * renders the first subject the service was built for, whoever asked. The store is the exception:
 * what it holds is what that build wrote beside it.
 */
const THE_RUNS_OWN = /\bPUBLIC_GITLAB_\w+/;

const COMPILED = new Map(sourcesOf('compiled').map(({ name, source }) => [name, source]));

const sourceOf = (name: string): string => {
  const source = COMPILED.get(name);

  if (source === undefined) throw new Error(`${name} is not a compiled source file: what this rules on has moved`);
  return source;
};

/** A static import, a re-export and a dynamic import, which is every way one file here names another. */
const SPECIFIER = /\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g;

/** A module of ours, on the alias or relative, under whichever extension it is written in. */
const target = (from: string, specifier: string): string | undefined => {
  const path = specifier.split(/[?#]/)[0];
  if (!/^[.~]/.test(path)) return undefined;

  const base = path.startsWith('~/') ? join('src', path.slice(2)) : join(dirname(from), path);

  return [base, `${base}.ts`, `${base}.vue`, `${base}.astro`].find((candidate) => COMPILED.has(candidate));
};

/** Every file a route pulls in, through however many other files it takes to get there. */
const reachedBy = (route: string, seen = new Set<string>()): Set<string> => {
  if (seen.has(route)) return seen;
  seen.add(route);

  for (const [, specifier] of sourceOf(route).matchAll(SPECIFIER)) {
    const reached = target(route, specifier);
    if (reached !== undefined) reachedBy(reached, seen);
  }
  return seen;
};

const routes = (): SourceFile[] =>
  sourcesOf('browser').filter(({ name }) => name.startsWith(`${ROUTES}/`) && name.endsWith('.astro'));

const reachedByRoutes = (): string[] => [...new Set(routes().flatMap(({ name }) => [...reachedBy(name)]))].sort();

describe('a report the service serves', () => {
  it('is read off the disk by the store, and by nothing else a route reaches', () => {
    const readers = reachedByRoutes().filter((name) => TAKES_THE_READER.test(sourceOf(name)));

    expect(readers).toEqual([LAYOUT, STORE].sort());
  });

  it('is narrowed by that module, rather than by whatever renders it', () => {
    expect(sourceOf(STORE)).toMatch(NARROWS);
    const elsewhere = reachedByRoutes().filter((name) => name !== STORE && NARROWS.test(sourceOf(name)));

    expect(elsewhere).toEqual([]);
  });

  it('is what the layout names its subject from, so a shared card is about whoever the page is', () => {
    expect(sourceOf(LAYOUT)).not.toMatch(THE_RUNS_SUBJECT);
    expect(routes().filter(({ source }) => !/<Layout\s+report=\{/.test(source))).toEqual([]);
  });

  // The year is the one the islands filter every record by, so a route taking it from the build
  // rather than from its own path serves one year's report under any year's URL.
  it('is asked for by a route that names nothing the build was told', () => {
    const fromTheBuild = routes().filter(({ source }) => THE_RUNS_OWN.test(source));

    expect(fromTheBuild.map(({ name }) => name)).toEqual([]);
    expect(sourceOf(STORE)).toMatch(THE_RUNS_OWN);
  });

  // The rules above read a walk and two files, and each reads as met on a walk that reached
  // nothing and a layout with no card on it.
  it('was read off a route, the chrome it renders and the projection it publishes', () => {
    const reached = reachedByRoutes();

    expect(routes().map(({ name }) => name)).not.toEqual([]);
    expect(reached.length).toBeGreaterThan(20);
    expect(reached).toContain(LAYOUT);
    expect(reached).toContain('src/web/index/GitLabRebasedStory.vue');
    expect(reached).toContain('src/web/projections/storySources.ts');
    expect(sourceOf(LAYOUT)).toContain('og:title');
    expect(sourceOf(LAYOUT)).toContain('report.user_info');
  });

  // The rules above are absence checks over patterns, so one that matches nothing is green forever.
  // The spellings here are the ones the tree uses, and the near misses each has to leave alone.
  it.each([
    ['the reader taken by a module', TAKES_THE_READER, "import { readPublishedData } from '~/cli/published_data';", true], // prettier-ignore
    ['one taken beside a type', TAKES_THE_READER, "import { type PublishedData, readPublishedData } from '~/cli/published_data';", true], // prettier-ignore
    ['not the type alone', TAKES_THE_READER, "import type { PublishedData } from '~/cli/published_data';", false],
    ['not the module that exports it', TAKES_THE_READER, 'export const readPublishedData = async (path) => {};', false], // prettier-ignore
    ['a narrowing', NARROWS, 'return narrowed(report);', true],
    ['not a mention of one', NARROWS, '// The report is narrowed before it gets here.', false],
    ['the run’s subject', THE_RUNS_SUBJECT, 'const username = import.meta.env.PUBLIC_GITLAB_USERNAME;', true],
    ['not the report’s', THE_RUNS_SUBJECT, 'const { username } = report.user_info;', false],
    ['the run’s year', THE_RUNS_OWN, 'const year = import.meta.env.PUBLIC_GITLAB_YEAR;', true],
    ['the run’s instance', THE_RUNS_OWN, 'instanceUrl={import.meta.env.PUBLIC_GITLAB_INSTANCE_URL}', true],
    ['not the year a path carried', THE_RUNS_OWN, "const asked = { year: Astro.params.year ?? '' };", false],
  ])('finds %s', (_case, pattern, line, expected) => {
    expect(pattern.test(line)).toBe(expected);
  });

  // A walk that followed no specifier reaches one file and reads as a route with nothing behind it.
  it.each([
    ['a neighbour', 'src/cli/narrowing.ts', './published_data', 'src/cli/published_data.ts'],
    ['one on the alias', STORE, '~/cli/narrowing', 'src/cli/narrowing.ts'],
    ['a component, written in another extension', STORE, '~/web/layouts/Layout.astro', LAYOUT],
    ['one named without its extension', STORE, '~/web/layouts/Layout', LAYOUT],
    ['a package, which names no file here', STORE, 'zod', undefined],
  ])('follows %s', (_case, from, specifier, expected) => {
    expect(target(from, specifier)).toBe(expected);
  });
});
