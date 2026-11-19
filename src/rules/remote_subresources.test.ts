import { describe, expect, it } from 'vitest';
import { importsOf, type Part, sourcesOf } from './tree';

// A remote subresource anywhere a browser reaches is published. The CLI renders no markup.
const SCRIPT_TAG = /<script\b[^>]*>/gi;
const LINK_TAG = /<link\b[^>]*>/gi;
const FETCHING_REL = /\brel=["'](?:stylesheet|preload|modulepreload|prefetch)["']/i;
const CONNECTING_REL = /\brel=["'](?:preconnect|dns-prefetch)["']/i;
const RUNTIME_SCRIPT = /\bcreateElement\s*\(\s*[`'"]script[`'"]/g;
const TAG_ORIGIN =
  /\b(?:googletagmanager\.com|google-analytics\.com|analytics\.google\.com|analytics\.gitlab\.com|server-side-tagging-\w+-uc\.a\.run\.app|cookielaw\.org|onetrust\.com)\b/g;

const MEASURING = 'src/service/measuring/';

// A command no page loads: it reads GA4, and links its report to it.
const SEASON_REPORT = 'src/service/season/reporting.ts';

// Attribute order is free in HTML, so the URL is read from the tag rather than matched in sequence.
const attribute = (tag: string, name: string) => new RegExp(`\\b${name}=["']([^"']*)["']`, 'i').exec(tag)?.[1] ?? '';

const isRemote = (url: string) => /^(https?:)?\/\//i.test(url);

function remoteSubresources(contents: string): string[] {
  const found: string[] = [];

  for (const [tag] of contents.matchAll(SCRIPT_TAG)) {
    if (isRemote(attribute(tag, 'src'))) found.push(tag);
  }
  for (const [tag] of contents.matchAll(LINK_TAG)) {
    if (FETCHING_REL.test(tag) && isRemote(attribute(tag, 'href'))) found.push(tag);
  }
  for (const { specifier } of importsOf(contents)) {
    if (isRemote(specifier)) found.push(specifier);
  }

  return found;
}

function remoteConnections(contents: string): string[] {
  const found: string[] = [];

  for (const [tag] of contents.matchAll(LINK_TAG)) {
    if (CONNECTING_REL.test(tag) && isRemote(attribute(tag, 'href'))) found.push(tag);
  }

  return found;
}

function tagsLoaded(contents: string): string[] {
  return [...contents.matchAll(RUNTIME_SCRIPT), ...contents.matchAll(TAG_ORIGIN)].map(([found]) => found);
}

const offendingIn = (found: (contents: string) => string[], part: Part = 'browser'): string[] =>
  sourcesOf(part).flatMap(({ name, source }) => found(source).map((offender) => `${name}: ${offender}`));

describe('browser-facing source', () => {
  const hint = (rel: string, href: string) => `<link rel="${rel}" href="${href}" />`;

  it('references no remote script, stylesheet or import', () => {
    expect(sourcesOf('browser').length).toBeGreaterThan(50);
    expect(offendingIn(remoteSubresources)).toEqual([]);
  });

  it('opens no connection to a third party', () => {
    expect(offendingIn(remoteConnections)).toEqual([]);
  });

  it.each([
    ['script', '<script src="https://cdn.example.com/chart.js"></script>'],
    ['scheme-relative script', '<script src="//cdn.example.com/chart.js"></script>'],
    ['stylesheet', hint('stylesheet', 'https://fonts.example.com/sans.css')],
    ['preloaded font', hint('preload', 'https://fonts.example.com/sans.woff2')],
    ['preloaded module', hint('modulepreload', 'https://cdn.example.com/chart.js')],
    ['prefetched page', hint('prefetch', 'https://cdn.example.com/next.html')],
    ['stylesheet pulled in from CSS', "@import url('https://fonts.example.com/sans.css');"],
    ['module', "import { chart } from 'https://cdn.example.com/chart.js';"],
  ])('would notice a remote %s', (_name, markup) => {
    expect(remoteSubresources(markup)).toHaveLength(1);
  });

  it('leaves a same-origin script and stylesheet alone', () => {
    expect(remoteSubresources('<script src="/assets/app.js"></script>')).toEqual([]);
    expect(remoteSubresources(hint('stylesheet', '/styles/site.css'))).toEqual([]);
  });

  it.each([
    ['preconnect', hint('preconnect', 'https://secure.gravatar.com')],
    ['dns-prefetch', hint('dns-prefetch', 'https://secure.gravatar.com')],
    ['scheme-relative', hint('preconnect', '//secure.gravatar.com')],
  ])('would notice a %s to a third party', (_name, tag) => {
    expect(remoteConnections(tag)).toHaveLength(1);
  });

  it('leaves a same-origin hint alone', () => {
    expect(remoteConnections(hint('dns-prefetch', '/assets'))).toEqual([]);
  });
});

describe('what loads the measurement tags', () => {
  it('is nowhere in what a fork builds, so a fork page loads neither tag', () => {
    expect(sourcesOf('fork').length).toBeGreaterThan(50);
    expect(
      offendingIn(tagsLoaded, 'fork'),
      `A fork page writes a script at runtime or names a tag's origin. Only the service measures, from ${MEASURING}.`,
    ).toEqual([]);
  });

  it('is the service’s measuring alone', () => {
    expect(
      offendingIn(tagsLoaded, 'service').filter(
        (offender) => !offender.startsWith(MEASURING) && !offender.startsWith(SEASON_REPORT),
      ),
      `A service page writes a script at runtime or names a tag's origin outside ${MEASURING}, which the policy is widened for.`,
    ).toEqual([]);
  });

  it.each([
    ['a script written at runtime', "const tag = document.createElement('script');"],
    ['Tag Manager', "tag.src = 'https://www.googletagmanager.com/gtm.js';"],
    ['OneTrust', '<link rel="dns-prefetch" href="https://cdn.cookielaw.org">'],
  ])('are found in %s', (_name, source) => {
    expect(tagsLoaded(source)).toHaveLength(1);
  });
});
