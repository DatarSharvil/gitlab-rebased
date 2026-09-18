import { describe, expect, it } from 'vitest';
import { pageHref, SITE_PAGES } from './sitePages';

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

  // A reader moving between pages stays on the site they were reading, which is the whole of what
  // the base is for: a link that lost it lands on the fork owner's page from a stranger's.
  it('keeps a reader under the site they were reading', () => {
    const under = SITE_PAGES.map(({ path }) => pageHref('/dmeister/2025', path));

    expect(under.filter((href) => !href.startsWith('/dmeister/2025'))).toEqual([]);
    expect(new Set(under).size).toBe(SITE_PAGES.length);
  });
});
