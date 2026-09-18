import { describe, expect, it } from 'vitest';
import { SITE_PAGES } from '~/web/components/sitePages';
import { sourcesOf, views } from './tree';

// A report has six pages, and two things publish them: a fork build, which prerenders one route
// each, and a service, which serves all six of one subject at their address. Each page is one
// view, rendered by both — so a page a fork publishes and a service does not is a link a visitor
// follows off the end of the site, and a page whose view only one of them renders is two pages.
//
// `SITE_PAGES` is the list the navbar offers, so a page missing from any of the three below is a
// page a reader is offered and nobody serves.

const WEB = 'src/web';
const PAGES = `${WEB}/pages`;
const ROUTE = 'src/service/pages/[subject]/[...year].astro';

/** Which page a view is the body of, as its navbar says. */
const ITS_PAGE = /\bcurrentPage="([^"]*)"/;

const forkPages = () => sourcesOf('pages').filter(({ name }) => name.endsWith('.astro'));

const sourceOf = (name: string): string => {
  const found = sourcesOf('browser').find((file) => file.name === name);

  if (found === undefined) throw new Error(`${name} is not in the tree: what this rules on has moved`);
  return found.source;
};

/** A view named in a template, which is how either half of the project renders one. */
const renders = (source: string, view: string): boolean => new RegExp(`<${view}\\b`).test(source);

/** A path the route's table has a view under, whether the key needed quoting or not. */
const serves = (route: string, path: string): boolean =>
  new RegExp(path === '' ? String.raw`''\s*:` : String.raw`(?:'${path}'|\b${path})\s*:`).test(route);

/** What each view is called, by the file it is in: the name both halves render it under. */
const nameOf = (view: string): string => (view.split('/').at(-1) ?? '').replace('.astro', '');

describe('every page of a report', () => {
  it('is one view, which is what makes a page the fork publishes and a page the service serves one page', () => {
    const named = views().map(({ source }) => ITS_PAGE.exec(source)?.[1]);

    expect(views().length).toBe(SITE_PAGES.length);
    expect(named.filter((page) => page === undefined)).toEqual([]);
    expect([...named].sort()).toEqual(SITE_PAGES.map(({ path }) => path).sort());
  });

  it('is rendered by one route the fork prerenders, under the chrome that names its subject', () => {
    const missing = views().filter(({ name }) => !forkPages().some(({ source }) => renders(source, nameOf(name))));

    expect(missing.map(({ name }) => name)).toEqual([]);
    expect(forkPages().length).toBe(SITE_PAGES.length);
  });

  // One route with the page in the address rather than six repeating it: every view is handed the
  // same thing, so the address is what picks which of them a visitor is reading.
  it('is served at the subject’s address, by the route that answers for them', () => {
    const served = sourceOf(ROUTE);
    const missing = views().filter(({ name }) => !new RegExp(`\\b${nameOf(name)}\\b`).test(served));

    expect(missing.map(({ name }) => name)).toEqual([]);
    expect(SITE_PAGES.filter(({ path }) => !serves(served, path))).toEqual([]);
  });

  // The three rules above compare computed sets, so a walk that found no view passes all of them.
  it('was read off the tree to say so', () => {
    expect(views().map(({ name }) => name)).toEqual([
      `${WEB}/code/CodeView.astro`,
      `${WEB}/impact/ImpactView.astro`,
      `${WEB}/index/StoryView.astro`,
      `${WEB}/overview/OverviewView.astro`,
      `${WEB}/social/SocialView.astro`,
      `${WEB}/stats/StatsView.astro`,
    ]);
    expect(forkPages().map(({ name }) => name)).toContain(`${PAGES}/overview.astro`);
    expect(SITE_PAGES.length).toBeGreaterThan(1);
  });

  // And each reads a pattern over a template, which a pattern matching nothing leaves met.
  it.each([
    ['the page a view is the body of', ITS_PAGE, '<NavBar currentPage="overview" base={base} year={year}>', 'overview'], // prettier-ignore
    ['the story, which is the site itself', ITS_PAGE, '<NavBar currentPage="" base={base} year={year}>', ''],
    ['nothing in a component with no navbar', ITS_PAGE, '<NavBar base={base} year={year}>', undefined],
  ])('finds %s', (_case, pattern, line, expected) => {
    expect(pattern.exec(line)?.[1]).toBe(expected);
  });

  it.each([
    ['a view rendered', '<OverviewView report={published} base="" />', 'OverviewView', true],
    ['not one named in prose', '// OverviewView is the body of the overview page.', 'OverviewView', false],
    ['not a longer name it is the start of', '<OverviewViewer report={published} />', 'OverviewView', false],
  ])('finds %s', (_case, line, view, expected) => {
    expect(renders(line, view)).toBe(expected);
  });

  it.each([
    ['a path the table has a view under', '  overview: OverviewView,', 'overview', true],
    ['the story, whose key is the empty one', "  '': StoryView,", '', true],
    ['not a path it has none under', '  overview: OverviewView,', 'stats', false],
  ])('finds %s', (_case, line, path, expected) => {
    expect(serves(line, path)).toBe(expected);
  });
});
