import { describe, expect, it } from 'vitest';
import { SITE_PAGES } from '~/web/components/sitePages';
import { sourcesOf } from './tree';

/** The one module that spells where a page of a site is, which is the only place that may. */
const SITE_PAGES_MODULE = 'src/web/components/sitePages.ts';

/** An address spelled against whatever document the browser is showing, at whatever depth that is. */
const AGAINST_THE_DOCUMENT = /(\bfrom\s*|\bimport\s*\(?\s*|@[a-z-]+\s+(?:url\(\s*)?)?(?:["'`])(\.{1,2}\/[^"'`]*)/g;

/** A page of the site written into an address by hand rather than asked of `pageHref`. */
const AN_ADDRESS = /\b(?:href|src)=\{?(?:["'`])([^"'`{}]*)/g;

const PAGES_OF_THE_SITE = new Set(SITE_PAGES.map(({ path }) => path).filter((path) => path !== ''));

const documentRelative = (source: string): string[] =>
  [...source.matchAll(AGAINST_THE_DOCUMENT)].flatMap(([, resolvedByTheBuild, address]) =>
    resolvedByTheBuild === undefined ? [address] : [],
  );

const spelledByHand = (source: string): string[] =>
  [...source.matchAll(AN_ADDRESS)]
    .map(([, address]) => address)
    .filter((address) => PAGES_OF_THE_SITE.has(address.replace(/^[./]+/, '')));

const browserSources = () => sourcesOf('browser').filter(({ name }) => name !== SITE_PAGES_MODULE);

const offendingIn = (found: (source: string) => string[]): string[] =>
  browserSources().flatMap(({ name, source }) => found(source).map((address) => `${name}: ${address}`));

describe('an address in browser-facing source', () => {
  it('is never spelled against the document, which is at one depth in a fork and another in a service', () => {
    expect(
      offendingIn(documentRelative),
      'a page of the site is `pageHref(base, path)` in a template and `pageUrl(base, path, location.href)` in an island, and an asset is whatever address the build emitted for it. Each of those resolves wherever the page is served from; `./` resolves against the document, which is one depth in a fork and another in the service.', // prettier-ignore
    ).toEqual([]);
  });

  it('never writes a page of the site into itself, the site being under the subject in a service', () => {
    expect(
      offendingIn(spelledByHand),
      `hand the page to \`pageHref(base, path)\` rather than writing its path into an address: ${[...PAGES_OF_THE_SITE].join(', ')} each sit under the site, which is \`/<subject>/<year>\` in the service.`, // prettier-ignore
    ).toEqual([]);
  });

  it('was read off the web app, the service and what they share', () => {
    const read = browserSources().map(({ name }) => name);

    expect(read).toContain('src/web/index/GitLabRebasedStory.vue');
    expect(read).toContain('src/web/components/audioManager.ts');
    expect(read).toContain('src/service/report/ServedControls.astro');
    expect(read).not.toContain(SITE_PAGES_MODULE);
    expect(PAGES_OF_THE_SITE.size).toBeGreaterThan(1);
  });

  it.each([
    ['a link to a page of the site', 'href="./overview"', 1],
    ['one reaching further up', '<img src="../_astro/rebased.png" />', 1],
    ['an address a module built', "return './_astro/' + filename;", 1],
    ['not a module a bundler resolves', "import { pageHref } from './sitePages';", 0],
    ['not one imported for its side effects', "import '../styles/multiselect.css';", 0],
    ['not one imported at the moment it is wanted', "await import('../assets/8bit/arcade-beat.mp3');", 0],
    ['not a stylesheet pulled in by a rule', "@import '../styles/theme.css';", 0],
    ['not one referenced by a rule', "@reference './theme.css';", 0],
    ['not an address the build emitted', '<audio src={track}></audio>', 0],
    ['not an address under the site', 'href={pageHref(base, "overview")}', 0],
  ])('finds %s', (_case, line, expected) => {
    expect(documentRelative(line)).toHaveLength(expected);
  });

  it.each([
    ['a page written into a link', '<a href="/overview">Explore Full Dashboard →</a>', 1],
    ['one written relative to the document', 'href="./overview"', 1],
    ['not the page asked of the one thing that spells it', 'href={pageHref(base, page.path)}', 0],
    ['not an asset that shares no name with a page', '<link rel="icon" href="/favicon.ico" />', 0],
    ['not a record on the instance', 'href="https://gitlab.example.com/a-group/a-project/-/merge_requests/1"', 0],
  ])('finds %s', (_case, line, expected) => {
    expect(spelledByHand(line)).toHaveLength(expected);
  });
});
