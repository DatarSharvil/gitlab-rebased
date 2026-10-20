import { describe, expect, it } from 'vitest';
import { SITE_PAGES } from '~/web/components/sitePages';
import { sourcesOf, views } from './tree';

const ROUTE = 'src/service/pages/[subject]/[...year].astro';

const PATHS = Object.keys(SITE_PAGES);

/** Which page a view is the body of, as its page shell says. */
const ITS_PAGE = /\bcurrentPage="([^"]*)"/;

const forkPages = () => sourcesOf('pages').filter(({ name }) => name.endsWith('.astro'));

const sourceOf = (name: string): string => {
  const found = sourcesOf('browser').find((file) => file.name === name);

  if (found === undefined) throw new Error(`${name} is not in the tree: what this rules on has moved`);
  return found.source;
};

/** A view named in a template, which is how either half of the project renders one. */
const renders = (source: string, view: string): boolean => new RegExp(`<${view}\\b`).test(source);

/** What each view is called, by the file it is in: the name both halves render it under. */
const nameOf = (view: string): string => (view.split('/').at(-1) ?? '').replace('.astro', '');

describe('every page of a report', () => {
  it('is one view, which is what makes a page the fork publishes and a page the service serves one page', () => {
    const named = views().map(({ source }) => ITS_PAGE.exec(source)?.[1]);

    expect(views().length).toBe(PATHS.length);
    expect(named.filter((page) => page === undefined)).toEqual([]);
    expect([...named].sort()).toEqual([...PATHS].sort());
  });

  it('is rendered by one route the fork prerenders, under the chrome that names its subject', () => {
    const missing = views().filter(({ name }) => !forkPages().some(({ source }) => renders(source, nameOf(name))));

    expect(missing.map(({ name }) => name)).toEqual([]);
    expect(forkPages().length).toBe(PATHS.length);
  });

  it('is served at the subject’s address, by the route that answers for them', () => {
    const served = sourceOf(ROUTE);
    const missing = views().filter(({ name }) => !new RegExp(`\\b${nameOf(name)}\\b`).test(served));

    expect(missing.map(({ name }) => name)).toEqual([]);
  });

  it.each([
    ['the page a view is the body of', ITS_PAGE, '<PageShell currentPage="overview" base={base} year={year}>', 'overview'], // biome-ignore format: one case a line
    ['the story, which is the site itself', ITS_PAGE, '<PageShell currentPage="" base={base} year={year}>', ''],
    ['nothing in a component with no page shell', ITS_PAGE, '<PageHeader title="Stats" />', undefined],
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
});
