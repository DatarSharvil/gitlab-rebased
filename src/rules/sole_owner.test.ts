import { describe, expect, it } from 'vitest';
import { sourcesOf } from './tree';

/**
 * Each of these was written into component after component, so a page ran one copy per island:
 * two dozen observers of the same class attribute, eight listeners on the same resize. A second
 * copy costs nothing visible and is only found by counting, which is what this counts.
 */
const OWNED = [
  {
    owner: 'src/web/components/composables/useDarkMode.ts',
    what: 'observes the document',
    pattern: /new MutationObserver\b/g,
  },
  {
    owner: 'src/web/components/composables/useDarkMode.ts',
    what: 'reads the theme class',
    // `Layout.astro` and `DarkModeToggle.astro` write it; nothing else may read it.
    pattern: /classList\.contains\(['"]dark['"]\)/g,
  },
  {
    owner: 'src/web/components/composables/useIsMobile.ts',
    what: 'listens for a resize',
    pattern: /addEventListener\(['"]resize['"]/g,
  },
  {
    owner: 'src/web/components/composables/useIsMobile.ts',
    what: 'reads the viewport width',
    pattern: /window\.innerWidth\b/g,
  },
];

// The CLI runs in node and has no document to watch, so it is not ruled on here.
describe('browser-facing source', () => {
  it('leaves the page-wide document and window state to its one owner', () => {
    const scanned = sourcesOf('browser');
    const offenders = scanned.flatMap(({ name, source }) =>
      OWNED.filter(({ owner }) => name !== owner).flatMap(({ owner, what, pattern }) =>
        [...source.matchAll(pattern)].map(([found]) => `${name}: ${found} — ${owner} ${what}`),
      ),
    );

    // An absence check passes a scan that read nothing, so pin that it read something.
    expect(scanned.length).toBeGreaterThan(50);
    expect(offenders).toEqual([]);
  });

  // A rule whose pattern no longer matches its own owner passes everything, silently.
  it.each(OWNED)('has an owner that still $what', ({ owner, pattern }) => {
    expect(sourcesOf('browser').find(({ name }) => name === owner)?.source).toMatch(pattern);
  });
});
