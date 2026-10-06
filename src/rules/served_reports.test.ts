import { dirname, join } from 'node:path/posix';
import { describe, expect, it } from 'vitest';
import { type SourceFile, sourcesOf } from './tree';

const SERVICE = 'src/service';
const ROUTES = `${SERVICE}/pages`;

/** The one module that answers for a subject, and so the only one that may read a report at all. */
const REPORTS = `${SERVICE}/serving/reports.ts`;

const SIDES = `${SERVICE}/serving/sides.ts`;

const PRIVATE_SIDE = `${SERVICE}/private/`;

const PRIVATE_READING = `${PRIVATE_SIDE}reading.ts`;

const THE_TABS_SENDER = `${SERVICE}/gather/sending.ts`;

/** Where the reports are, and so the one module a route may reach that opens a database. */
const STORE = `${SERVICE}/serving/store.ts`;

/** The one other opener, which hands a suite a store of its own and must make it somewhere to be. */
const A_STORE_DOUBLE = `${SERVICE}/testing/storeDouble.ts`;

/** Where a store that stands in for that one lives, which is nowhere a route may read a report from. */
const STANDING_IN = `${SERVICE}/testing/`;

/** The chrome a report is rendered under, which is handed what it names rather than reading any of it. */
const LAYOUT = 'src/web/layouts/Layout.astro';

/** Taking the reader is what lets a file read a report; the module that exports it is not one. */
const TAKES_THE_READER = /\bimport\s*\{[^}]*\breadPublishedData\b[^}]*\}\s*from/;
const TAKES_A_SIDE = /\bimport\s*\{[^}]*\b(?:reportFor|accepted)\b[^}]*\}\s*from/;
const NARROWS = /\bprivate(?:Epics|Issues|MergeRequests)\s*:\s*\[\s*\]/;
const JOINS = /\bjoined\s*\(/;
const OPENS_A_DATABASE = /\b(?:from|import)\s*\(?\s*['"]pg['"]/;

/** The runs the store holds beside the reports, and the record sets they saved, as anything reading them asks. */
const READS_A_RUN = /\.\s*(?:runs\s*\(\s*\)|setsOf\s*\()/;

/** What a response says a cache may not ignore. */
const SAYS_WHAT_IT_VARIES_BY = /\bheaders\s*\.\s*set\s*\(\s*['"]vary['"]/i;

/** What a response says a cache may keep of it. */
const SAYS_WHAT_A_CACHE_MAY_KEEP = /\bheaders\s*\.\s*set\s*\(\s*['"]cache-control['"]/i;

/** A header named in a route rather than taken off the answer, which is a second licence to issue. */
const NAMES_A_HEADER_OF_ITS_OWN = /\bheaders\s*\.\s*set\s*\(\s*['"][\w-]+['"]\s*,/i;

/** Every header the answer carried, applied without the route knowing which they are. */
const APPLIES_WHAT_IT_WAS_HANDED = /\bheaders\s*\.\s*set\s*\(\s*[A-Za-z_$][\w$]*\s*,/;

/** The subject named on the preview card is the report's or the run's, and only one of them travels. */
const THE_RUNS_SUBJECT = /PUBLIC_GITLAB_USERNAME/;

const THE_RUNS_OWN = /(?:import\.meta|process)\.env\.PUBLIC_\w+/;

/** What a route hands the layout, which is every figure on the card a shared link previews. */
const HANDED_OVER = ['username', 'year', 'instanceUrl', 'privateWork'];

/** The chrome a report is rendered under, as a route renders it. */
const RENDERS_THE_LAYOUT = /<Layout\b[^>]*>/;

/** The module that answers for a subject being called: today by `answerFor`, which calls `reportFor`. */
const SERVES_A_REPORT = /\b(?:reportFor|answerFor)\s*\(/;

/** Where the licence is decided, so the rules below name a module rather than a vacuous route. */
const ANSWERS_FOR_A_SUBJECT = `${SERVICE}/report/answering.ts`;

/** The one route with a licence of its own to issue: a password form is nobody's to keep. */
const THE_GATE = `${SERVICE}/pages/unlock.astro`;

const COMPILED = new Map(sourcesOf('compiled').map(({ name, source }) => [name, source]));

const sourceOf = (name: string): string => {
  const source = COMPILED.get(name);

  if (source === undefined) throw new Error(`${name} is not a compiled source file: what this rules on has moved`);
  return source;
};

/** A static import, a re-export and a dynamic import, which is every way one file here names another. */
const SPECIFIER = /\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g;

/** TypeScript erases an import of types alone, so it reaches nothing at runtime. */
const ONLY_TYPES = /\bimport\s+type\s*\{[^}]*\}\s*from\s*['"][^'"]+['"]/g;

/** A module of ours, on the alias or relative, under whichever extension it is written in. */
const target = (from: string, specifier: string): string | undefined => {
  const path = specifier.split(/[?#]/)[0];
  if (!/^[.~]/.test(path)) return undefined;

  const base = path.startsWith('~/') ? join('src', path.slice(2)) : join(dirname(from), path);

  return [base, `${base}.ts`, `${base}.vue`, `${base}.astro`].find((candidate) => COMPILED.has(candidate));
};

const imported = (from: string): string[] =>
  [...sourceOf(from).replace(ONLY_TYPES, '').matchAll(SPECIFIER)].flatMap(
    ([, specifier]) => target(from, specifier) ?? [],
  );

/** Every file a route pulls in, through however many other files it takes to get there. */
const reachedBy = (route: string, seen = new Set<string>()): Set<string> => {
  if (seen.has(route)) return seen;
  seen.add(route);

  for (const reached of imported(route)) reachedBy(reached, seen);
  return seen;
};

const routes = (): SourceFile[] =>
  sourcesOf('browser').filter(({ name }) => name.startsWith(`${ROUTES}/`) && name.endsWith('.astro'));

const reachedByRoutes = (): string[] => [...new Set(routes().flatMap(({ name }) => [...reachedBy(name)]))].sort();

describe('a report the service serves', () => {
  it('is put through the gate by the module that answers for a subject, and by nothing else a route reaches', () => {
    expect(reachedByRoutes().length).toBeGreaterThan(20);

    const readers = reachedByRoutes().filter((name) => TAKES_THE_READER.test(sourceOf(name)));

    expect(
      readers,
      'the store keeps a blob an older CLI may have written, so what comes out of it is parsed against the schemas the site is built from rather than trusted.',
    ).toEqual([REPORTS]);
  });

  it('is read through the module that composes the sides, and through nothing else a route reaches', () => {
    const takers = reachedByRoutes().filter((name) => TAKES_A_SIDE.test(sourceOf(name)));

    expect(
      takers,
      `a route that takes a side itself serves whatever that side reads, in any mode: take \`theSides()\` from ${SIDES}.`,
    ).toEqual([SIDES]);
  });

  it('is served as it is stored, nothing a route reaches narrowing it', () => {
    const narrowing = reachedByRoutes().filter((name) => NARROWS.test(sourceOf(name)));

    expect(
      narrowing,
      'the store holds public reports only, so a reading has nothing to take out: refuse private work in `storedReport`, where a report is stored.',
    ).toEqual([]);
  });

  it('reaches the private side through the module that composes the sides, and through nothing else', () => {
    const importers = [...COMPILED.keys()].filter(
      (name) => !name.startsWith(PRIVATE_SIDE) && imported(name).some((one) => one.startsWith(PRIVATE_SIDE)),
    );

    expect(
      importers,
      `the private side is wired by the mode alone: take what it serves through \`theSides()\` from ${SIDES}, and split a run in ${THE_TABS_SENDER}.`,
    ).toEqual([THE_TABS_SENDER, SIDES]);
  });

  it('is joined with private work on the private side, and nowhere else', () => {
    const joining = [...COMPILED].filter(([, source]) => JOINS.test(source)).map(([name]) => name);

    expect(joining).toContain(PRIVATE_READING);
    expect(
      joining.filter((name) => !name.startsWith(PRIVATE_SIDE)),
      `a join anywhere else hands a subject's private work to a reading that never asked whose page it is: join in ${PRIVATE_SIDE}.`,
    ).toEqual([]);
  });

  // The licence itself is asserted in `answering.test.ts`; a regex can see who decides it, never what they decided.
  it('is answered for by one module, which is where a cache is told what the answer came with', () => {
    const answering = sourceOf(ANSWERS_FOR_A_SUBJECT);

    expect(SAYS_WHAT_IT_VARIES_BY.test(answering), `${ANSWERS_FOR_A_SUBJECT} says nothing a cache may not ignore`).toBe(
      true,
    );
    expect(
      SAYS_WHAT_A_CACHE_MAY_KEEP.test(answering),
      `${ANSWERS_FOR_A_SUBJECT} says nothing of what may be kept`,
    ).toBe(true);
  });

  it('is served by a route that applies that answer rather than naming a header of its own', () => {
    const deciding = routes().filter(({ source }) => NAMES_A_HEADER_OF_ITS_OWN.test(source));
    const silent = routes().filter(
      ({ source }) => SERVES_A_REPORT.test(source) && !APPLIES_WHAT_IT_WAS_HANDED.test(source),
    );

    expect(
      deciding.map(({ name }) => name),
      'a header a route spells is a licence decided twice: take the headers off the answer and set what it carried.',
    ).toEqual([THE_GATE]);
    expect(
      silent.map(({ name }) => name),
      'a route that comes by an answer and sets none of its headers leaves a shared cache to keep the page as it likes.',
    ).toEqual([]);
  });

  // A second opener a route could reach is a second answer to whose reports there are.
  it('is found in one store, which is the one module a route reaches that opens a database', () => {
    const openers = sourcesOf('compiled').filter(({ source }) => OPENS_A_DATABASE.test(source));

    expect(openers.map(({ name }) => name)).toEqual([STORE, A_STORE_DOUBLE]);
    expect(reachedByRoutes()).not.toContain(A_STORE_DOUBLE);
  });

  // A store that opens no database is invisible to the rule above, so the directory is what rules it out.
  it('is answered out of the store and never out of one standing in for it', () => {
    const standingIn = reachedByRoutes().filter((name) => name.startsWith(STANDING_IN));

    expect(
      standingIn,
      'a route reaching a store meant for a suite serves whatever that suite put in it: hand the route the one the service opens.',
    ).toEqual([]);
  });

  it('is what a route reads out of the store, no route reaching the runs that wrote one or the sets they saved', () => {
    const readers = reachedByRoutes().filter((name) => READS_A_RUN.test(sourceOf(name)));

    expect(readers).toEqual([]);
  });

  it('is what the layout names its subject, its year and its instance from', () => {
    expect(sourceOf(LAYOUT)).not.toMatch(THE_RUNS_SUBJECT);
    const withheld = routes().flatMap(({ name, source }) => {
      const opening = RENDERS_THE_LAYOUT.exec(source)?.[0];
      if (opening === undefined) return [];

      return HANDED_OVER.filter((prop) => !new RegExp(`\\b${prop}=\\{`).test(opening)).map(
        (prop) => `${name}: ${prop}`,
      );
    });

    expect(withheld).toEqual([]);
  });

  it('is rendered under that layout by every route that comes by one, or the route comes by none', () => {
    const unchromed = routes().filter(({ source }) => SERVES_A_REPORT.test(source) && !RENDERS_THE_LAYOUT.test(source));

    expect(unchromed.map(({ name }) => name)).toEqual([]);
  });

  it('is asked for and rendered off the request, nothing a route reaches naming what the build was told', () => {
    const service = sourcesOf('browser')
      .filter(({ name }) => name.startsWith(`${SERVICE}/`))
      .map(({ name }) => name);
    const fromTheBuild = [...new Set([...service, ...reachedByRoutes()])].filter((name) =>
      THE_RUNS_OWN.test(sourceOf(name)),
    );

    expect(fromTheBuild.sort()).toEqual([]);
  });

  it.each([
    ['the reader taken by a module', TAKES_THE_READER, "import { readPublishedData } from '~/cli/published_data';", true], // biome-ignore format: one case a line
    ['one taken beside a type', TAKES_THE_READER, "import { type PublishedData, readPublishedData } from '~/cli/published_data';", true], // biome-ignore format: one case a line
    ['not the type alone', TAKES_THE_READER, "import type { PublishedData } from '~/cli/published_data';", false],
    ['not the module that exports it', TAKES_THE_READER, 'export const readPublishedData = async (path) => {};', false], // biome-ignore format: one case a line
    ['a side taken by a module', TAKES_A_SIDE, "import { type Asked, reportFor } from './reports';", true],
    ['the acceptor taken', TAKES_A_SIDE, "import { accepted } from '../publish/accepting';", true],
    ['not the sides composed', TAKES_A_SIDE, "import { theSides } from '../serving/sides';", false],
    ['a join', JOINS, 'report: await reportIn(joined(served.report, part), at),', true],
    ['not the join defined', JOINS, 'const joined = (report: unknown, part: unknown): unknown => {', false],
    ['a private bucket emptied', NARROWS, 'issues: { ...report.issues, privateIssues: [] },', true],
    ['not one read', NARROWS, 'const { privateIssues } = report.issues;', false],
    ['what a response varies by', SAYS_WHAT_IT_VARIES_BY, "Astro.response.headers.set('vary', 'cookie');", true],
    ['not another header set', SAYS_WHAT_IT_VARIES_BY, "Astro.response.headers.set('cache-control', 'private');", false], // biome-ignore format: one case a line
    ['what a cache may keep', SAYS_WHAT_A_CACHE_MAY_KEEP, "'cache-control': cachingFor(served),", false],
    ['one a module names', SAYS_WHAT_A_CACHE_MAY_KEEP, "headers.set('cache-control', served.caching);", true],
    ['not what it varies by', SAYS_WHAT_A_CACHE_MAY_KEEP, "Astro.response.headers.set('vary', 'cookie');", false],
    ['a header a route spells', NAMES_A_HEADER_OF_ITS_OWN, "Astro.response.headers.set('vary', 'cookie');", true],
    ['not one it was handed', NAMES_A_HEADER_OF_ITS_OWN, 'Astro.response.headers.set(name, value);', false],
    ['a header taken off an answer', APPLIES_WHAT_IT_WAS_HANDED, 'Astro.response.headers.set(name, value);', true],
    ['not one spelled in place', APPLIES_WHAT_IT_WAS_HANDED, "Astro.response.headers.set('vary', 'cookie');", false],
    ['a database opened', OPENS_A_DATABASE, "import { Pool } from 'pg';", true],
    ['one opened at runtime instead', OPENS_A_DATABASE, "const { Pool } = await import('pg');", true],
    ['not a package of nearly that name', OPENS_A_DATABASE, "import { parse } from 'pg-connection-string';", false], // biome-ignore format: one case a line
    ['the runs read out of a store', READS_A_RUN, 'const [latest] = store.runs();', true],
    ['the sets a run saved', READS_A_RUN, 'const held = await into.setsOf(of.username, year);', true],
    ['not the store answering with them', READS_A_RUN, 'runs: async () => (await asked(RUNS)).map(runIn),', false], // biome-ignore format: one case a line
    ['not one named in prose', OPENS_A_DATABASE, '// The store is the one that reaches pg.', false],
    ['the run’s subject', THE_RUNS_SUBJECT, 'const username = import.meta.env.PUBLIC_GITLAB_USERNAME;', true],
    ['not the report’s', THE_RUNS_SUBJECT, 'const { username } = Astro.props;', false],
    ['the run’s year', THE_RUNS_OWN, 'const year = import.meta.env.PUBLIC_GITLAB_YEAR;', true],
    ['the run’s instance', THE_RUNS_OWN, 'instanceUrl={import.meta.env.PUBLIC_GITLAB_INSTANCE_URL}', true],
    ['one an integration would take', THE_RUNS_OWN, 'const year = process.env.PUBLIC_GITLAB_YEAR;', true],
    ['not the year a path carried', THE_RUNS_OWN, "const asked = { year: Astro.params.year ?? '' };", false],
    ['not the key a loader reads out of a file', THE_RUNS_OWN, "instanceUrl: 'PUBLIC_GITLAB_INSTANCE_URL',", false],
    ['a layout rendered', RENDERS_THE_LAYOUT, '<Layout report={page.report} year={asked.year} instanceUrl={url}>', true], // biome-ignore format: one case a line
    ['not one named in prose', RENDERS_THE_LAYOUT, '// The chrome is Layout, which every route renders.', false],
    ['a report served', SERVES_A_REPORT, 'const served = await reportFor(asked);', true],
    ['not the module it is taken from', SERVES_A_REPORT, "import { reportFor } from '../../../reports';", false],
  ])('finds %s', (_case, pattern, line, expected) => {
    expect(pattern.test(line)).toBe(expected);
  });

  // A walk that followed no specifier reaches one file and reads as a route with nothing behind it.
  it.each([
    ['a neighbour', SIDES, './reports', REPORTS],
    ['one on the alias', REPORTS, '~/cli/published_data', 'src/cli/published_data.ts'],
    ['a component, written in another extension', REPORTS, '~/web/layouts/Layout.astro', LAYOUT],
    ['one named without its extension', REPORTS, '~/web/layouts/Layout', LAYOUT],
    ['a package, which names no file here', REPORTS, 'zod', undefined],
  ])('follows %s', (_case, from, specifier, expected) => {
    expect(target(from, specifier)).toBe(expected);
  });
});
