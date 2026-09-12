import { describe, expect, it } from 'vitest';
import { sourcesOf } from './tree';

// A remote subresource anywhere a browser reaches is published. The CLI renders no markup.
const SCRIPT_TAG = /<script\b[^>]*>/gi;
const LINK_TAG = /<link\b[^>]*>/gi;
const REMOTE_IMPORT = /@import\s+(?:url\()?["']?(?:https?:)?\/\/[^"')\s]+/gi;
const FETCHING_REL = /\brel=["'](?:stylesheet|preload|modulepreload|prefetch)["']/i;
// preconnect and dns-prefetch fetch nothing, so they are not subresources — but they open a real
// DNS lookup and TLS handshake to the host from every reader of every published fork.
const CONNECTING_REL = /\brel=["'](?:preconnect|dns-prefetch)["']/i;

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
  for (const [statement] of contents.matchAll(REMOTE_IMPORT)) {
    found.push(statement);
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

const offendingIn = (found: (contents: string) => string[]): string[] =>
  sourcesOf('browser').flatMap(({ name, source }) => found(source).map((offender) => `${name}: ${offender}`));

describe('browser-facing source', () => {
  const hint = (rel: string, href: string) => `<link rel="${rel}" href="${href}" />`;

  it('references no remote script, stylesheet or import', () => {
    expect(offendingIn(remoteSubresources)).toEqual([]);
  });

  // Blind to a URL the CLI supplies: a `src` bound to published data is a third-party fetch this
  // scan cannot see, and the instance's own `dns-prefetch` passes only because its href is an
  // expression. What keeps data-driven avatars on the instance is `instanceAvatarUrl`, not this.
  it('opens no connection to a third party', () => {
    expect(offendingIn(remoteConnections)).toEqual([]);
  });

  // Both rules above are absence checks, and each passes a scan that read nothing.
  it('read the web app and what it shares with the CLI to say so', () => {
    expect(sourcesOf('browser').length).toBeGreaterThan(50);
  });

  // They pass a detector that matches nothing too. These are the spellings a remote subresource
  // arrives in, one per `rel` the fetching pattern names, and the same-origin ones it must leave.
  it.each([
    ['script', '<script src="https://cdn.example.com/chart.js"></script>'],
    ['scheme-relative script', '<script src="//cdn.example.com/chart.js"></script>'],
    ['stylesheet', hint('stylesheet', 'https://fonts.example.com/sans.css')],
    ['preloaded font', hint('preload', 'https://fonts.example.com/sans.woff2')],
    ['preloaded module', hint('modulepreload', 'https://cdn.example.com/chart.js')],
    ['prefetched page', hint('prefetch', 'https://cdn.example.com/next.html')],
    ['stylesheet pulled in from CSS', "@import url('https://fonts.example.com/sans.css');"],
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
