import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const sourceRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

const SOURCE_FILE = /\.(astro|vue|ts|js|mjs)$/;
const NOT_SHIPPED = /\.test\.ts$/;

// The web app and what it shares with the CLI. The CLI runs in node and has no document to watch.
const BROWSER_TREE = ['web', 'shared'];

/**
 * Each of these was written into component after component, so a page ran one copy per island:
 * two dozen observers of the same class attribute, eight listeners on the same resize. A second
 * copy costs nothing visible and is only found by counting, which is what this counts.
 */
const OWNED = [
  {
    owner: 'web/components/composables/useDarkMode.ts',
    what: 'observes the document',
    pattern: /new MutationObserver\b/g,
  },
  {
    owner: 'web/components/composables/useDarkMode.ts',
    what: 'reads the theme class',
    // `Layout.astro` and `DarkModeToggle.astro` write it; nothing else may read it.
    pattern: /classList\.contains\(['"]dark['"]\)/g,
  },
  {
    owner: 'web/components/composables/useIsMobile.ts',
    what: 'listens for a resize',
    pattern: /addEventListener\(['"]resize['"]/g,
  },
  {
    owner: 'web/components/composables/useIsMobile.ts',
    what: 'reads the viewport width',
    pattern: /window\.innerWidth\b/g,
  },
];

async function sourceFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(path);
      return SOURCE_FILE.test(entry.name) && !NOT_SHIPPED.test(entry.name) ? [path] : [];
    }),
  );
  return nested.flat();
}

describe('browser-facing source', () => {
  it('leaves the page-wide document and window state to its one owner', async () => {
    const scanned = (await Promise.all(BROWSER_TREE.map((dir) => sourceFiles(join(sourceRoot, dir))))).flat();
    const offenders: string[] = [];

    for (const path of scanned) {
      const name = relative(sourceRoot, path);
      const contents = await readFile(path, 'utf8');
      for (const { owner, what, pattern } of OWNED) {
        if (name === owner) continue;
        for (const [found] of contents.matchAll(pattern)) {
          offenders.push(`${name}: ${found} — ${owner} ${what}`);
        }
      }
    }

    // An absence check passes a scan that read nothing, so pin that it read something.
    expect(scanned.length).toBeGreaterThan(50);
    expect(offenders).toEqual([]);
  });

  // A rule whose pattern no longer matches its own owner passes everything, silently.
  it.each(OWNED)('has an owner that still $what', async ({ owner, pattern }) => {
    expect(await readFile(join(sourceRoot, owner), 'utf8')).toMatch(pattern);
  });
});
