import { describe, expect, it } from 'vitest';
import { pageHref } from './sitePages';

describe('where a page of a site is', () => {
  it.each([
    ['the story of the site a fork publishes', '', '', '/'],
    ['the story of a subject’s site', '/dmeister/2025', '', '/dmeister/2025'],
    ['a page of theirs', '/dmeister/2025', 'overview', '/dmeister/2025/overview'],
  ])('is %s', (_case, base, path, expected) => {
    expect(pageHref(base, path)).toBe(expected);
  });
});
