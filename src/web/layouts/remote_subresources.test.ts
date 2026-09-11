import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const sourceRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

// The web app and what it shares with the CLI: both reach a browser, and a remote subresource in
// either is published. The CLI itself renders no markup.
const BROWSER_TREE = ['web', 'shared'];

const SOURCE_FILE = /\.(astro|vue|html|css|ts|js|mjs)$/;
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

async function sourceFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(path);
      return SOURCE_FILE.test(entry.name) ? [path] : [];
    }),
  );
  return nested.flat();
}

const browserFacingFiles = async (): Promise<string[]> =>
  (await Promise.all(BROWSER_TREE.map((dir) => sourceFiles(join(sourceRoot, dir))))).flat();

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

describe('browser-facing source', () => {
  it('references no remote script, stylesheet or import', async () => {
    const offenders: string[] = [];

    for (const path of await browserFacingFiles()) {
      for (const found of remoteSubresources(await readFile(path, 'utf8'))) {
        offenders.push(`${relative(sourceRoot, path)}: ${found}`);
      }
    }

    expect(offenders).toEqual([]);
  });

  // Blind to a URL the CLI supplies: a `src` bound to published data is a third-party fetch this
  // scan cannot see, and the instance's own `dns-prefetch` passes only because its href is an
  // expression. What keeps data-driven avatars on the instance is `instanceAvatarUrl`, not this.
  it('opens no connection to a third party', async () => {
    const scanned = await browserFacingFiles();
    const offenders: string[] = [];

    for (const path of scanned) {
      for (const found of remoteConnections(await readFile(path, 'utf8'))) {
        offenders.push(`${relative(sourceRoot, path)}: ${found}`);
      }
    }

    // An absence check passes a scan that read nothing, so pin that it read something.
    expect(scanned.length).toBeGreaterThan(50);
    expect(offenders).toEqual([]);
  });

  // Assembled rather than written out, because the scan above reads this file too.
  const hint = (rel: string, href: string) => `<link rel="${rel}" href="${href}" />`;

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
