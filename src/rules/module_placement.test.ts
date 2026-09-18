import { existsSync, statSync } from 'node:fs';
import { join as onDisk } from 'node:path';
import { basename, dirname, join } from 'node:path/posix';
import { describe, expect, it } from 'vitest';
import { directoriesIn, ROOT, sourcesOf } from '~/rules/tree';

const WEB = 'src/web';
const FIGURES = `${WEB}/figures`;
const COMPONENTS = `${WEB}/components`;

const isSource = (name: string): boolean =>
  name.endsWith('.vue') || name.endsWith('.astro') || (name.endsWith('.ts') && !name.endsWith('.test.ts'));

// A static import, a re-export and a dynamic import, which is every way one file here names another.
const SPECIFIER = /\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g;

const COMPILED = new Map(sourcesOf('compiled').map((file) => [file.name, file.source]));

const sourceOf = (name: string): string => {
  const source = COMPILED.get(name);

  if (source === undefined) throw new Error(`${name} is not a compiled source file`);
  return source;
};

/** A specifier one file resolves against another. A package name is not one, and neither is `node:fs`. */
const target = (from: string, specifier: string): string | null => {
  const path = specifier.split(/[?#]/)[0];
  if (path.startsWith('~/')) return join('src', path.slice(2));
  return path.startsWith('.') ? join(dirname(from), path) : null;
};

const fileAt = (base: string): string | null =>
  [base, `${base}.ts`, `${base}.vue`, `${base}.astro`].find((candidate) => {
    const path = onDisk(ROOT, candidate);
    return existsSync(path) && statSync(path).isFile();
  }) ?? null;

const linksOf = (from: string): (string | null)[] =>
  [...sourceOf(from).matchAll(SPECIFIER)]
    .map(([, specifier]) => target(from, specifier))
    .filter((base): base is string => base !== null)
    .map(fileAt);

/** Every file a page pulls in, through however many other files it takes to get there. */
const reachedBy = (page: string): Set<string> => {
  const seen = new Set<string>();
  const walk = (from: string): void => {
    if (seen.has(from)) return;
    seen.add(from);
    for (const link of linksOf(from)) {
      if (link !== null && isSource(link)) walk(link);
    }
  };
  walk(page);
  return seen;
};

const pages = (): string[] => sourcesOf('pages').map(({ name }) => name);

const namesIn = (dir: string): string[] =>
  sourcesOf('web')
    .map(({ name }) => name)
    .filter((name) => name.startsWith(`${dir}/`));

const pageDirs = (): { page: string; dir: string }[] =>
  pages()
    .map((page) => ({ page, dir: join(dirname(page), '..', basename(page, '.astro')) }))
    .filter(({ dir }) => directoriesIn(WEB).includes(dir));

const sharedDirs = (): string[] => [FIGURES, COMPONENTS, ...directoriesIn(COMPONENTS)];

const DECIDED_OTHERWISE = ['assets', 'layouts', 'pages', 'projections', 'styles', 'testing'].map((dir) => `${WEB}/${dir}`); // prettier-ignore

const decidedByReaderCount = (): string[] => [...sharedDirs(), ...pageDirs().map(({ dir }) => dir)];

/** Every source file a directory holds itself, which for a page's own is its islands and figures. */
const sourcesIn = (dir: string): string[] => namesIn(dir).filter((name) => dirname(name) === dir);

/** How many pages reach each source in those directories, counting the ones no page reaches as none. */
const readerCount = (): Map<string, number> => {
  const counts = new Map(
    decidedByReaderCount()
      .flatMap(sourcesIn)
      .map((source) => [source, 0]),
  );
  for (const page of pages()) {
    for (const reached of reachedBy(page)) {
      const count = counts.get(reached);
      if (count !== undefined) counts.set(reached, count + 1);
    }
  }
  return counts;
};

const sorted = (names: Iterable<string>): string[] => [...names].sort();

describe('where a module in the web app sits', () => {
  it('puts everything more than one page reads in a shared directory, and nothing else there', () => {
    const crossPage = [...readerCount()].filter(([, pagesReading]) => pagesReading > 1).map(([source]) => source);

    expect(sorted(crossPage)).toEqual(sorted(sharedDirs().flatMap(sourcesIn)));
  });

  it('leaves no directory undecided', () => {
    const under = directoriesIn(WEB);

    expect(under.filter((dir) => ![...decidedByReaderCount(), ...DECIDED_OTHERWISE].includes(dir))).toEqual([]);
    expect(DECIDED_OTHERWISE.filter((dir) => !under.includes(dir))).toEqual([]);
  });

  it('leaves a page directory holding only what its own page reads', () => {
    const misfiled = pageDirs().flatMap(({ page, dir }) => {
      const reached = reachedBy(page);
      return [...directoriesIn(dir), ...sourcesIn(dir).filter((source) => !reached.has(source))];
    });

    expect(
      sorted(misfiled),
      'how many pages reach a module is what decides where it sits: what one page reads sits beside that page, what two read has nowhere to sit but a shared directory.', // prettier-ignore
    ).toEqual([]);
  });

  it('walked the import graph of all six pages to say so', () => {
    expect(pages()).toHaveLength(6);
    expect(sorted(pageDirs().map(({ dir }) => dir))).toEqual(['code', 'impact', 'index', 'overview', 'social', 'stats'].map((page) => `${WEB}/${page}`)); // prettier-ignore
    expect([...reachedBy(`${WEB}/pages/index.astro`)]).toContain(`${WEB}/index/GitLabRebasedStory.vue`);
    expect([...readerCount().values()].filter((pagesReading) => pagesReading > 0).length).toBeGreaterThan(50);
  });

  it('resolved every specifier it followed, so no module reads as unreachable', () => {
    const broken = [...new Set(pages().flatMap((page) => [...reachedBy(page)]))].filter((from) =>
      linksOf(from).includes(null),
    );

    expect(sorted(broken)).toEqual([]);
  });

  it.each([
    ['a static import', "import { mean } from './mergeRequestDurations';", [`${FIGURES}/mergeRequestDurations`]],
    ['a type-only one, which is a reading declared', "import type { ActivitySources } from './activity';", [`${FIGURES}/activity`]], // prettier-ignore
    ['a re-export', "export { isPerson } from './people';", [`${FIGURES}/people`]],
    ['a dynamic import', "const { isPerson } = await import('./people');", [`${FIGURES}/people`]],
    ['one reaching across on the alias', "import type { PublishedData } from '~/cli/published_data';", ['src/cli/published_data']], // prettier-ignore
    ['an asset with a Vite query on it', "import icon from '../assets/icons/mr.svg?raw';", [`${WEB}/assets/icons/mr.svg`]], // prettier-ignore
    ['a package, which names no file here', "import { ref } from 'vue';", []],
    ['a path named outside an import', "const owner = './people';", []],
  ])('follows %s', (_case, line, expected) => {
    const followed = [...line.matchAll(SPECIFIER)].map(([, specifier]) => target(`${FIGURES}/people.ts`, specifier));

    expect(followed.filter((base): base is string => base !== null)).toEqual(expected);
  });
});

const SERVICE = 'src/service';

/** Where what a second route starts reading goes, and the line the two rules beside this one draw. */
const AUTHORISING = `${SERVICE}/authorising`;
const SERVING = `${SERVICE}/serving`;

const ROUTE_DIRS: Readonly<Record<string, string>> = {
  [`${SERVICE}/pages/index.astro`]: `${SERVICE}/index`,
  [`${SERVICE}/pages/authorised.astro`]: `${SERVICE}/authorised`,
  [`${SERVICE}/pages/gather.astro`]: `${SERVICE}/gather`,
  [`${SERVICE}/pages/publish.ts`]: `${SERVICE}/publish`,
  [`${SERVICE}/pages/[subject]/[...year].astro`]: `${SERVICE}/report`,
};

const RUNNING = `${SERVICE}/running`;

const SERVICE_DECIDED_OTHERWISE = [`${SERVICE}/pages`, `${SERVICE}/testing`, RUNNING];

const serviceSources = (): string[] => sourcesOf('service').map(({ name }) => name);

const routes = (): string[] => sourcesOf('routes').map(({ name }) => name);

/** Which routes reach each module the service holds, counting one no route reaches as unread. */
const routesReading = (): Map<string, string[]> => {
  const reading = new Map(
    serviceSources()
      .filter((name) => !name.startsWith(`${SERVICE}/pages/`))
      .map((name) => [name, [] as string[]]),
  );

  for (const route of routes()) {
    for (const reached of reachedBy(route)) {
      reading.get(reached)?.push(route);
    }
  }
  return reading;
};

const inDir = (dir: string) => (name: string): boolean => dirname(name) === dir; // prettier-ignore

describe('where a module in the service sits', () => {
  it('puts everything more than one route reads in a shared directory, and nothing else there', () => {
    const misplaced = [...routesReading()].flatMap(([name, reading]) => {
      const shared = [AUTHORISING, SERVING].includes(dirname(name));

      return shared === reading.length > 1 ? [] : [`${name}: ${reading.length} routes`];
    });

    expect(
      sorted(misplaced),
      'the service is held to the same count as the web app, from its routes rather than from the fork\u2019s pages.', // prettier-ignore
    ).toEqual([]);
  });

  it('puts what one route reads in that route’s own directory, and nothing else there', () => {
    const misfiled = [...routesReading()].flatMap(([name, reading]) => {
      const [route] = reading;
      const own = route === undefined ? undefined : ROUTE_DIRS[route];

      if (reading.length !== 1 || own === undefined) return Object.values(ROUTE_DIRS).includes(dirname(name)) ? [name] : []; // prettier-ignore
      return dirname(name) === own ? [] : [`${name}: read by ${route}`];
    });

    expect(sorted(misfiled)).toEqual([]);
  });

  it('leaves no directory undecided, and no module loose above them', () => {
    const decided = [AUTHORISING, SERVING, ...Object.values(ROUTE_DIRS), ...SERVICE_DECIDED_OTHERWISE];
    const under = directoriesIn(SERVICE);

    expect(under.filter((dir) => !decided.includes(dir))).toEqual([]);
    expect(decided.filter((dir) => !under.includes(dir))).toEqual([]);
    expect(serviceSources().filter(inDir(SERVICE))).toEqual([]);
  });

  it('walked the import graph of every route to say so', () => {
    const reading = routesReading();

    expect(sorted(routes())).toEqual(sorted([...Object.keys(ROUTE_DIRS), `${SERVICE}/pages/reports/[subject].ts`]));
    expect([...reading].filter(([, read]) => read.length > 1).length).toBeGreaterThan(5);
    expect([...reading].filter(([, read]) => read.length === 1).length).toBeGreaterThan(5);
    const running = [...reading].filter(([name]) => dirname(name) === RUNNING);

    expect(running.length).toBeGreaterThan(1);
    expect(running.flatMap(([, read]) => read)).toEqual([]);
    expect([...reachedBy(`${SERVICE}/pages/gather.astro`)]).toContain(`${SERVICE}/gather/gathering.ts`);
  });

  it('resolved every specifier it followed, so no module reads as unreachable', () => {
    const broken = [...new Set(routes().flatMap((route) => [...reachedBy(route)]))].filter((from) =>
      linksOf(from).includes(null),
    );

    expect(sorted(broken)).toEqual([]);
  });
});
