import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const sourceRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const SOURCE_FILE = /\.(astro|vue|ts|js|mjs)$/;
const NOT_SHIPPED = /\.(test|stories)\.ts$/;
const TEST_HELPERS = 'testing';
const HARDCODED_HOST = /\bgitlab\.com\b/g;

// The web app and what it shares with the CLI. The CLI itself takes the instance as a flag and
// defaults it to gitlab.com, which is correct there.
const BROWSER_TREE = ['web', 'shared'];

// The one link on the site that is about this project rather than the reader's instance.
const ALLOWED = new Set(['web/components/Footer.astro']);

async function sourceFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return entry.name === TEST_HELPERS ? [] : sourceFiles(path);
      return SOURCE_FILE.test(entry.name) && !NOT_SHIPPED.test(entry.name) ? [path] : [];
    }),
  );
  return nested.flat();
}

describe('browser-facing source', () => {
  it('names no instance host, so every link follows the instance the run targeted', async () => {
    const offenders: string[] = [];

    for (const directory of BROWSER_TREE) {
      for (const path of await sourceFiles(join(sourceRoot, directory))) {
        const name = relative(sourceRoot, path);
        if (ALLOWED.has(name)) continue;
        for (const [found] of (await readFile(path, 'utf8')).matchAll(HARDCODED_HOST)) {
          offenders.push(`${name}: ${found}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });
});
