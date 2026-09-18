import { existsSync, statSync } from 'node:fs';
import { join as onDisk } from 'node:path';
import { basename, dirname, join } from 'node:path/posix';
import { describe, expect, it } from 'vitest';
import { directoriesIn, ROOT, sourcesOf } from '~/rules/tree';

// Which directory a module belongs in, decided by walking the import graph rather than by
// judgement. A module a reader count decides cannot widen a page — a projection settled what it
// sees before it saw it — so the only question left is how many pages reach it: what a single page
// reads sits beside that page, and what two pages read has nowhere to sit but a shared directory.
//
// The service is held to the same count, from its routes rather than from the fork's pages. The one
// thing that does not transfer is how a page's own directory is found: the web app's is derived from
// the page's filename, and a route here is `[subject]/[year]/index.astro`. That map is spelled out
// below for the reason `DECIDED_OTHERWISE` is — a name a rule computes is a name a rename empties
// without the rule noticing.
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

  // A page reaching out of the compiled tree would otherwise read as a file with nothing in it,
  // and drop every edge past it along with the modules only those edges reach.
  if (source === undefined) throw new Error(`${name} is not a compiled source file`);
  return source;
};

/** A specifier one file resolves against another. A package name is not one, and neither is `node:fs`. */
const target = (from: string, specifier: string): string | null => {
  const path = specifier.split(/[?#]/)[0];
  if (path.startsWith('~/')) return join('src', path.slice(2));
  return path.startsWith('.') ? join(dirname(from), path) : null;
};

// Asked of the disk rather than of `tree`, because a specifier reaches an asset as readily as a
// module and an SVG is in no part of the tree.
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

// A page's directory sits beside `pages/`, not in it: a TypeScript file under `pages/` is routed as
// an endpoint. The filter makes a missing one fail the pin below rather than drop it from both rules.
const pageDirs = (): { page: string; dir: string }[] =>
  pages()
    .map((page) => ({ page, dir: join(dirname(page), '..', basename(page, '.astro')) }))
    .filter(({ dir }) => directoriesIn(WEB).includes(dir));

/**
 * Where what a second page starts reading goes: `figures/` if it is a figure computed over a
 * projection, and `components/` — in whichever subdirectory it has there — if it is the chrome, a
 * leaf an island composes, a page-wide composable or the audio manager. Which of the two is a
 * judgement no count can make; what a count settles is that it is in one of them, and that nothing
 * only one page reads is.
 */
const sharedDirs = (): string[] => [FIGURES, COMPONENTS, ...directoriesIn(COMPONENTS)];

/**
 * The directories a reader count does not decide, because something else already has: Astro's own
 * two, what a page publishes, the helpers a test reaches for, the stylesheets and the static
 * assets. What that something is differs each time, which is as much as this needs to say.
 */
const DECIDED_OTHERWISE = ['assets', 'layouts', 'pages', 'projections', 'styles', 'testing'].map((dir) => `${WEB}/${dir}`); // prettier-ignore

/**
 * The directories whose contents are decided by how many pages read them: the shared ones and each
 * page's own. Every source in them is counted rather than the figures alone — a composable, an icon
 * table or an island one page reads is in the same position as a figure, and a second reader moves
 * it to the same place.
 */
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

  // Between the two lists that is every directory directly under `src/web/`. One on neither is one
  // a module landed in for want of anywhere obvious, and so one no rule rules on: `lib/` held the
  // audio manager alone while six pages played it.
  it('leaves no directory undecided', () => {
    const under = directoriesIn(WEB);

    expect(under.filter((dir) => ![...decidedByReaderCount(), ...DECIDED_OTHERWISE].includes(dir))).toEqual([]);
    // That list is the only one spelled out rather than read off the disk, so a directory renamed
    // out from under it leaves behind a name excusing nothing, and the rule above reads as met.
    expect(DECIDED_OTHERWISE.filter((dir) => !under.includes(dir))).toEqual([]);
  });

  // The rule above counts readers without asking which page they were, so one page's island is in
  // the right position in another page's directory. A directory named for a page claims more than
  // a count can check, and this is what makes the name true.
  it('leaves a page directory holding only what its own page reads', () => {
    const misfiled = pageDirs().flatMap(({ page, dir }) => {
      const reached = reachedBy(page);
      // Both rules read a directory's own entries, so a module in a subdirectory is under
      // neither. A page's slice is its islands, its figures and their tests — nothing to nest —
      // so a subdirectory is reported rather than walked into.
      return [...directoriesIn(dir), ...sourcesIn(dir).filter((source) => !reached.has(source))];
    });

    expect(sorted(misfiled)).toEqual([]);
  });

  // The rules above compare computed sets, so a walk that reaches nothing fails them rather than
  // passing. These say the walk is the whole graph: every page, every module, and no dead link
  // quietly dropping an edge on the way.
  it('walked the import graph of all six pages to say so', () => {
    expect(pages()).toHaveLength(6);
    // A page directory that went missing would take its modules out of both rules silently, and
    // each reads a smaller pool as a pool with nothing wrong in it.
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

  // A spelling `SPECIFIER` misses is an edge the walk never takes, which reads as a module one
  // fewer page than really does. These are the spellings the web app uses, and the two it does not.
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

/**
 * Which directory holds what one route reads. Not every route has one: the endpoint answering with
 * a subject's years reads the store and nothing of its own, so it is absent here and the pin below
 * is what says that is the reason rather than an omission.
 */
const ROUTE_DIRS: Readonly<Record<string, string>> = {
  [`${SERVICE}/pages/index.astro`]: `${SERVICE}/index`,
  [`${SERVICE}/pages/authorised.astro`]: `${SERVICE}/authorised`,
  [`${SERVICE}/pages/gather.astro`]: `${SERVICE}/gather`,
  [`${SERVICE}/pages/publish.ts`]: `${SERVICE}/publish`,
  [`${SERVICE}/pages/[subject]/[year]/index.astro`]: `${SERVICE}/report`,
};

/**
 * What the service runs rather than serves — the loader that fills the store and the gather that
 * fills it from an instance — which no route reaches and no count can therefore place. Astro's own
 * and the doubles a test reaches for are likewise placed by something other than a count of routes.
 */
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

    expect(sorted(misplaced)).toEqual([]);
  });

  // The rule above says a module one route reads is not shared. This says where it is instead:
  // beside the route that reads it, so a directory named for a route holds that route's own.
  it('puts what one route reads in that route’s own directory, and nothing else there', () => {
    const misfiled = [...routesReading()].flatMap(([name, reading]) => {
      const [route] = reading;
      const own = route === undefined ? undefined : ROUTE_DIRS[route];

      if (reading.length !== 1 || own === undefined) return Object.values(ROUTE_DIRS).includes(dirname(name)) ? [name] : []; // prettier-ignore
      return dirname(name) === own ? [] : [`${name}: read by ${route}`];
    });

    expect(sorted(misfiled)).toEqual([]);
  });

  // Between the three lists that is every directory under `src/service/`, and nothing is above
  // them. One on none is one a module landed in for want of anywhere obvious.
  it('leaves no directory undecided, and no module loose above them', () => {
    const decided = [AUTHORISING, SERVING, ...Object.values(ROUTE_DIRS), ...SERVICE_DECIDED_OTHERWISE];
    const under = directoriesIn(SERVICE);

    expect(under.filter((dir) => !decided.includes(dir))).toEqual([]);
    // Spelled out rather than read off the disk, so a directory renamed out from under either list
    // leaves behind a name excusing nothing and the rules above read as met.
    expect(decided.filter((dir) => !under.includes(dir))).toEqual([]);
    expect(serviceSources().filter(inDir(SERVICE))).toEqual([]);
  });

  // The rules above compare computed sets, so a walk that reached nothing passes all three. This
  // says the walk is the whole graph, and that both sides of the count are populated.
  it('walked the import graph of every route to say so', () => {
    const reading = routesReading();

    expect(sorted(routes())).toEqual(sorted([...Object.keys(ROUTE_DIRS), `${SERVICE}/pages/reports/[subject].ts`]));
    expect([...reading].filter(([, read]) => read.length > 1).length).toBeGreaterThan(5);
    expect([...reading].filter(([, read]) => read.length === 1).length).toBeGreaterThan(5);
    // What the service runs is in the count as modules no route reads, which is what excuses their
    // position: a count of routes places the rest of the tree and cannot place these.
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
