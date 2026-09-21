import { describe, expect, it } from 'vitest';
import { pageHref, pageUrl, SITE_PAGES } from './sitePages';

describe('the pages of the site', () => {
  it('opens on the story, which is the site itself rather than a page under it', () => {
    expect(SITE_PAGES[0].path).toBe('');
    expect(SITE_PAGES.filter(({ path }) => path === '')).toHaveLength(1);
  });

  it('names each of them once, by a path no address has to escape', () => {
    expect(SITE_PAGES.map(({ path }) => path)).toEqual(['', 'overview', 'stats', 'social', 'code', 'impact']);
    expect(SITE_PAGES.filter(({ path }) => path !== encodeURIComponent(path))).toEqual([]);
  });
});

describe('where a page of a site is', () => {
  it.each([
    ['the story of the site a fork publishes', '', '', '/'],
    ['a page of it', '', 'overview', '/overview'],
    ['the story of a subject’s site', '/dmeister/2025', '', '/dmeister/2025'],
    ['a page of theirs', '/dmeister/2025', 'overview', '/dmeister/2025/overview'],
  ])('is %s', (_case, base, path, expected) => {
    expect(pageHref(base, path)).toBe(expected);
  });

  it('keeps a reader under the site they were reading', () => {
    const under = SITE_PAGES.map(({ path }) => pageHref('/dmeister/2025', path));

    expect(under.filter((href) => !href.startsWith('/dmeister/2025'))).toEqual([]);
    expect(new Set(under).size).toBe(SITE_PAGES.length);
  });
});

describe('where a page of a site is for a browser already reading one', () => {
  const PUBLISHED = 'https://a-namespace.gitlab.io/a-project';
  const SERVED = 'https://rebased.example.com';

  it.each([
    ['the directory a fork was published to, which it could not have known when it was built', `${PUBLISHED}/index.html`], // biome-ignore format: one case a line
    ['that directory named as itself', `${PUBLISHED}/`],
    ['that directory with no trailing slash to resolve against, which drops it for a plain `new URL`', PUBLISHED], // biome-ignore format: one case a line
    ['that directory named twice over, which a host may answer for', `${PUBLISHED}//`],
  ])('is under %s', (_case, story) => {
    expect(pageUrl('', 'overview', story)).toBe(`${PUBLISHED}/overview`);
  });

  it('is under a project whose name carries a dot, which is no filename for all that it looks like one', () => {
    const dotted = 'https://a-namespace.gitlab.io/a.project';

    expect(pageUrl('', 'overview', dotted)).toBe(`${dotted}/overview`);
    expect(pageUrl('', 'overview', `${dotted}/index.html`)).toBe(`${dotted}/overview`);
  });

  it.each([
    ['named as itself', 'https://a-namespace.gitlab.io/'],
    ['named by the page in it', 'https://a-namespace.gitlab.io/index.html'],
  ])('is under the root of a fork published to one %s, that being the whole of the site', (_case, story) => {
    expect(pageUrl('', 'overview', story)).toBe('https://a-namespace.gitlab.io/overview');
  });

  it.each([
    ['the story, which the service serves with no trailing slash to resolve against', `${SERVED}/dmeister/2025`],
    ['a page under it', `${SERVED}/dmeister/2025/stats`],
  ])('is under the subject whose site it is, read from %s', (_case, story) => {
    expect(pageUrl('/dmeister/2025', 'overview', story)).toBe('/dmeister/2025/overview');
  });

  it('reaches every page of a fork’s site from its story, wherever that site was published', () => {
    const under = SITE_PAGES.filter(({ path }) => path !== '').map(({ path }) =>
      pageUrl('', path, `${PUBLISHED}/index.html`),
    );

    expect(under.filter((url) => !url.startsWith(`${PUBLISHED}/`))).toEqual([]);
    expect(new Set(under).size).toBe(SITE_PAGES.length - 1);
  });
});
