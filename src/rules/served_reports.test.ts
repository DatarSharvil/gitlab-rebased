import { dirname, join } from 'node:path/posix';
import { describe, expect, it } from 'vitest';
import { type SourceFile, sourcesOf } from './tree';

// `narrowed` takes the private records out of a report, and `src/service/reports.ts` is where that
// happens. These rules keep it the one way in: a route that read a report for itself would hold
// the whole of one, and so would a route that reached a component reading its own — which is what
// would put the fork owner's name and face on a stranger's page.
//
// One report has two projections, and which of them a route holds turns on who is looking. The
// rules below count that decision too: made once, in the same module, and never by a template.
//
// The chrome is the other half. Everything it names — the subject, the year, the instance, the
// hour the report was gathered — a fork build is told and a service is not, and Vite inlines what
// a build is told: a page reading one renders whoever the service was built for, whoever asked.

const SERVICE = 'src/service';
const ROUTES = `${SERVICE}/pages`;

/** The one module that answers for a subject, and so the only one that may read a report at all. */
const REPORTS = `${SERVICE}/serving/reports.ts`;

/** Where the reports are, and so the one module that may open a database. */
const STORE = `${SERVICE}/serving/store.ts`;

/** The chrome a report is rendered under, which is handed what it names rather than reading any of it. */
const LAYOUT = 'src/web/layouts/Layout.astro';

/** Taking the reader is what lets a file read a report; the module that exports it is not one. */
const TAKES_THE_READER = /\bimport\s*\{[^}]*\breadPublishedData\b[^}]*\}\s*from/;
const NARROWS = /\bnarrowed\s*\(/;
const OPENS_A_DATABASE = /\bfrom\s*['"]node:sqlite['"]/;

/** The runs the store holds beside the reports, as anything reading them out of it asks. */
const READS_A_RUN = /\.\s*runs\s*\(\s*\)/;

/** Whether the person looking is the person the page is about, which is what picks the projection. */
const MATCHES_THE_SUBJECT = /\btheirOwnPage\s*\(/;

/** What a response says a cache may not ignore. Told nothing, one hands a subject's own year on. */
const SAYS_WHAT_IT_VARIES_BY = /\bheaders\s*\.\s*set\s*\(\s*['"]vary['"]/i;

/** What a response says a cache may keep of it, which for a subject's own reading is none of it. */
const SAYS_WHAT_A_CACHE_MAY_KEEP = /\bheaders\s*\.\s*set\s*\(\s*['"]cache-control['"]/i;

/** The subject named on the preview card is the report's or the run's, and only one of them travels. */
const THE_RUNS_SUBJECT = /PUBLIC_GITLAB_USERNAME/;

/**
 * Anything the build was told rather than the request. Vite inlines it, so a page rendering one
 * renders whatever the service happened to be built for, whoever asked — and the year it renders
 * is the one every island filters its records by.
 */
const THE_RUNS_OWN = /(?:import\.meta|process)\.env\.PUBLIC_\w+/;

/** What a route hands the layout, which is every figure on the card a shared link previews. */
const HANDED_OVER = ['username', 'year', 'instanceUrl', 'privateWork'];

/** The chrome a report is rendered under, as a route renders it. */
const RENDERS_THE_LAYOUT = /<Layout\b[^>]*>/;

/** A route that comes by a report, which is the one module that answers for a subject being called. */
const SERVES_A_REPORT = /\breportFor\s*\(/;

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
  // The chrome takes what it names as props, so the one module a route reaches that reads a report
  // at all is the one that answers for a subject — and a second reader is a second answer to whose
  // page this is, on a page already rendering somebody's.
  it('is put through the gate by the module that answers for a subject, and by nothing else a route reaches', () => {
    const readers = reachedByRoutes().filter((name) => TAKES_THE_READER.test(sourceOf(name)));

    expect(readers).toEqual([REPORTS]);
  });

  it('is narrowed by that module, rather than by whatever renders it', () => {
    expect(sourceOf(REPORTS)).toMatch(NARROWS);
    const elsewhere = reachedByRoutes().filter((name) => name !== REPORTS && NARROWS.test(sourceOf(name)));

    expect(elsewhere).toEqual([]);
  });

  // A route deciding it for itself is a second answer to whose figures these are, and a template
  // deciding it is no decision at all: the props are serialised by then.
  it('is matched against whoever is looking by that module, and by nothing else a route reaches', () => {
    expect(sourceOf(REPORTS)).toMatch(MATCHES_THE_SUBJECT);
    const elsewhere = reachedByRoutes().filter((name) => name !== REPORTS && MATCHES_THE_SUBJECT.test(sourceOf(name)));

    expect(elsewhere).toEqual([]);
  });

  // Two requests for one address are two pages when one of them carried the subject's cookie. A
  // cache told nothing of that serves whichever it saw first to whoever asks next.
  it('is served by a route that says a cache may not ignore the cookie it came with', () => {
    const silent = routes().filter(({ source }) => SERVES_A_REPORT.test(source) && !SAYS_WHAT_IT_VARIES_BY.test(source)); // prettier-ignore

    expect(silent.map(({ name }) => name)).toEqual([]);
  });

  // A finished year is a licence to keep the page forever, and the same route answers with a
  // subject's own reading of it. Silent, the two are one default: whatever the cache in front of
  // the service does with an answer it was told nothing about.
  it('is served by a route that says what a cache may keep of it', () => {
    const silent = routes().filter(({ source }) => SERVES_A_REPORT.test(source) && !SAYS_WHAT_A_CACHE_MAY_KEEP.test(source)); // prettier-ignore

    expect(silent.map(({ name }) => name)).toEqual([]);
  });

  // A second opener is a second answer to which reports there are, and to whose they are.
  it('is found in one store, which is the one module here that opens a database', () => {
    const openers = sourcesOf('compiled').filter(({ source }) => OPENS_A_DATABASE.test(source));

    expect(openers.map(({ name }) => name)).toEqual([STORE]);
  });

  // A server run records why it stopped, and what a gather was reading when it stopped is the
  // subject's work: the withholding the CLI does keys on a variable that is false in a service. The
  // row is the operator's, and #187 is what turns it into something a route may answer with.
  it('is what a route reads out of the store, no route reaching the runs that wrote one', () => {
    const readers = reachedByRoutes().filter((name) => READS_A_RUN.test(sourceOf(name)));

    expect(readers).toEqual([]);
  });

  // Handed none of them, the layout would name the subject the build was for and prefetch the
  // instance that build was told about — on a page about somebody else, of another year, gathered
  // somewhere else.
  it('is what the layout names its subject, its year and its instance from', () => {
    expect(sourceOf(LAYOUT)).not.toMatch(THE_RUNS_SUBJECT);
    const withheld = routes().flatMap(({ name, source }) => {
      const opening = RENDERS_THE_LAYOUT.exec(source)?.[0];
      if (opening === undefined) return [];

      return HANDED_OVER.filter((prop) => !new RegExp(`\\b${prop}=\\{`).test(opening)).map((prop) => `${name}: ${prop}`); // prettier-ignore
    });

    expect(withheld).toEqual([]);
  });

  // The rule above says nothing about a route that renders no layout, and one of them renders no
  // report either: the address an instance sends a browser back to from an authorisation screen
  // carries a code, not a subject. This is what keeps that an exemption rather than the way round
  // the rule — a route that comes by a report renders it under the chrome that names it.
  it('is rendered under that layout by every route that comes by one, or the route comes by none', () => {
    const unchromed = routes().filter(({ source }) => SERVES_A_REPORT.test(source) && !RENDERS_THE_LAYOUT.test(source));

    expect(unchromed.map(({ name }) => name)).toEqual([]);
  });

  // The store carries the year, the subject and the instance of every report it holds, so there is
  // nothing left for the service to take from the build it was made by. Everything a route reaches
  // rather than the service's own files alone: the chrome and the views are the fork's, and one of
  // them reading what the fork build was told renders it on a page about somebody else.
  it('is asked for and rendered off the request, nothing a route reaches naming what the build was told', () => {
    const service = sourcesOf('browser').filter(({ name }) => name.startsWith(`${SERVICE}/`)).map(({ name }) => name); // prettier-ignore
    const fromTheBuild = [...new Set([...service, ...reachedByRoutes()])].filter((name) => THE_RUNS_OWN.test(sourceOf(name))); // prettier-ignore

    expect(fromTheBuild.sort()).toEqual([]);
  });

  // The rules above read a walk and two files, and each reads as met on a walk that reached
  // nothing and a layout with no card on it.
  it('was read off a route, the chrome it renders and the projection it publishes', () => {
    const reached = reachedByRoutes();

    expect(routes().map(({ name }) => name)).not.toEqual([]);
    expect(reached.length).toBeGreaterThan(20);
    expect(reached).toContain(LAYOUT);
    expect(reached).toContain('src/web/components/NavBar.astro');
    expect(reached).toContain('src/web/index/StoryView.astro');
    expect(reached).toContain('src/web/index/GitLabRebasedStory.vue');
    expect(reached).toContain('src/web/projections/storySources.ts');
    expect(sourceOf(LAYOUT)).toContain('og:title');
    // The rule above reads the layout for a variable it must not name, which a layout naming
    // nothing at all passes: this is one it does.
    expect(sourceOf(LAYOUT)).toContain('Astro.props');
    expect(sourcesOf('browser').filter(({ name }) => name.startsWith(`${SERVICE}/`)).length).toBeGreaterThan(2);
    // Both layout rules above read as met on a set of routes where none renders one and none
    // serves a report, which is every route having been exempted from each.
    expect(routes().filter(({ source }) => RENDERS_THE_LAYOUT.test(source))).not.toEqual([]);
    expect(routes().filter(({ source }) => SERVES_A_REPORT.test(source))).not.toEqual([]);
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
    ['a viewer matched against a subject', MATCHES_THE_SUBJECT, 'theirOwnPage(looking, report.user_info, at)', true],
    ['not the module that answers it', MATCHES_THE_SUBJECT, 'export const theirOwnPage = (', false],
    ['what a response varies by', SAYS_WHAT_IT_VARIES_BY, "Astro.response.headers.set('vary', 'cookie');", true],
    ['not another header set', SAYS_WHAT_IT_VARIES_BY, "Astro.response.headers.set('cache-control', 'private');", false], // prettier-ignore
    ['what a cache may keep', SAYS_WHAT_A_CACHE_MAY_KEEP, "headers.set('cache-control', cachingFor(served));", true],
    ['not what it varies by', SAYS_WHAT_A_CACHE_MAY_KEEP, "Astro.response.headers.set('vary', 'cookie');", false],
    ['a database opened', OPENS_A_DATABASE, "import { DatabaseSync } from 'node:sqlite';", true],
    ['the runs read out of a store', READS_A_RUN, 'const [latest] = store.runs();', true],
    ['not the store answering with them', READS_A_RUN, 'runs: () => runs.all().map(runIn),', false],
    ['not one named in prose', OPENS_A_DATABASE, '// The store is the one that reaches node:sqlite.', false],
    ['the run’s subject', THE_RUNS_SUBJECT, 'const username = import.meta.env.PUBLIC_GITLAB_USERNAME;', true],
    ['not the report’s', THE_RUNS_SUBJECT, 'const { username } = Astro.props;', false],
    ['the run’s year', THE_RUNS_OWN, 'const year = import.meta.env.PUBLIC_GITLAB_YEAR;', true],
    ['the run’s instance', THE_RUNS_OWN, 'instanceUrl={import.meta.env.PUBLIC_GITLAB_INSTANCE_URL}', true],
    ['one an integration would take', THE_RUNS_OWN, 'const year = process.env.PUBLIC_GITLAB_YEAR;', true],
    ['not the year a path carried', THE_RUNS_OWN, "const asked = { year: Astro.params.year ?? '' };", false],
    ['not the key a loader reads out of a file', THE_RUNS_OWN, "instanceUrl: 'PUBLIC_GITLAB_INSTANCE_URL',", false],
    ['a layout rendered', RENDERS_THE_LAYOUT, '<Layout report={page.report} year={asked.year} instanceUrl={url}>', true], // prettier-ignore
    ['not one named in prose', RENDERS_THE_LAYOUT, '// The chrome is Layout, which every route renders.', false],
    ['a report served', SERVES_A_REPORT, 'const served = await reportFor(asked);', true],
    ['not the module it is taken from', SERVES_A_REPORT, "import { reportFor } from '../../../reports';", false],
  ])('finds %s', (_case, pattern, line, expected) => {
    expect(pattern.test(line)).toBe(expected);
  });

  // A walk that followed no specifier reaches one file and reads as a route with nothing behind it.
  it.each([
    ['a neighbour', 'src/cli/narrowing.ts', './published_data', 'src/cli/published_data.ts'],
    ['one on the alias', REPORTS, '~/cli/narrowing', 'src/cli/narrowing.ts'],
    ['a component, written in another extension', REPORTS, '~/web/layouts/Layout.astro', LAYOUT],
    ['one named without its extension', REPORTS, '~/web/layouts/Layout', LAYOUT],
    ['a package, which names no file here', REPORTS, 'zod', undefined],
  ])('follows %s', (_case, from, specifier, expected) => {
    expect(target(from, specifier)).toBe(expected);
  });
});
