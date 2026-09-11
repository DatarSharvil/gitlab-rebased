import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PUBLISHED_DATA_DIR, PUBLISHED_FILES } from '~/cli/published_data';

// The route from the output directory into a page runs through `src/cli/published_data.ts`, which
// reads the bytes and parses each file against the schema the CLI wrote it from. An import goes
// round that: the bundler inlines whatever is on disk and infers a type from it, and neither end is
// checked. Nothing needs one, that module included, so this counts the sites that exist rather than
// judging a new one, as the suites beside it do: an import fails here and is ruled on in review.
const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = dirname(SRC);

const inScope = (path: string): boolean =>
  path.endsWith('.vue') || path.endsWith('.astro') || (path.endsWith('.ts') && !path.endsWith('.test.ts'));

const sources = (dir: string = SRC): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      return sources(path);
    }
    return inScope(path) ? [path] : [];
  });

// Everything the build compiles: the CLI, the pages and components, and the config that wires the
// gate onto the build. A published file reaching a bundle from any of them is the same defect.
const scanned = (): string[] => [...sources(), join(ROOT, 'astro.config.ts')];

// A specifier a bundler resolves: a static import or a re-export, a dynamic import, and the glob
// that would take a directory of them at once.
const SPECIFIER = /\b(?:from|import(?:\.meta\.glob)?)\s*\(?\s*(['"`])([^'"`]+)\1/g;

// Either half is enough. The directory catches an output file no schema covers yet; the file name
// catches one read back from wherever `--outputPath` pointed. The query is Vite's, not the path's.
// The directory is a path rather than one segment now, and it is matched slash-bounded, so a
// directory whose name merely starts with it does not read as published data.
const isPublished = (specifier: string): boolean => {
  const path = specifier.split(/[?#]/)[0];
  const fileName = path.split('/').at(-1);
  return `/${path}`.includes(`/${PUBLISHED_DATA_DIR}/`) || PUBLISHED_FILES.some((file) => fileName === `${file}.json`);
};

const directImports = (source: string): string[] =>
  [...source.matchAll(SPECIFIER)].map(([, , specifier]) => specifier).filter(isPublished);

const tally = (): Record<string, number> =>
  Object.fromEntries(
    scanned()
      .map((path) => [relative(ROOT, path), directImports(readFileSync(path, 'utf8')).length] as const)
      .filter(([, found]) => found > 0)
      .sort(),
  );

describe('the source tree', () => {
  it('imports a published file nowhere, so `readPublishedData` is the only way one reaches a page', () => {
    expect(tally()).toEqual({});
  });

  it('read the CLI, the pages, the components and the build config to say so', () => {
    const read = scanned().map((path) => relative(ROOT, path));

    expect(read.length).toBeGreaterThan(100);
    expect(read).toContain(join('src', 'web', 'pages', 'index.astro'));
    expect(read).toContain(join('src', 'web', 'components', 'rebased', 'GitLabRebasedStory.vue'));
    expect(read).toContain(join('src', 'cli', 'published_data.ts'));
    expect(read).toContain('astro.config.ts');
  });

  // The rule above passes on an empty tally, so a detector that matches nothing is green forever.
  // Assembled from the module's own list, or these samples are the imports they stand for.
  const published = (file: string) => `../../${PUBLISHED_DATA_DIR}/${file}.json`;
  const elsewhere = (file: string) => `../../out/${file}.json`;

  it.each(PUBLISHED_FILES)('finds an import of %s', (file) => {
    expect(directImports(`import data from '${published(file)}';`)).toHaveLength(1);
  });

  it.each([
    ['a re-export', `export { default as data } from '${published('issues')}';`, 1],
    ['a dynamic import', `const data = await import('${published('epics')}');`, 1],
    ['one built from a template', `const data = await import(\`../../${PUBLISHED_DATA_DIR}/\${file}.json\`);`, 1],
    ['a glob of the whole directory', `const all = import.meta.glob('../../${PUBLISHED_DATA_DIR}/*.json');`, 1],
    ['one of a file no schema covers yet', `import data from '../../${PUBLISHED_DATA_DIR}/whatever.json';`, 1],
    ['one from wherever the run was told to write', `import data from '${elsewhere('issues')}';`, 1],
    ['one asked for as text', `import raw from '${elsewhere('epics')}?raw';`, 1],
    ['one climbing out of the alias', `import data from '~/../${PUBLISHED_DATA_DIR}/issues.json';`, 1],
    ['a JSON file that is not published', "import pkg from '../../package.json';", 0],
    ['an asset staged under the same tmp/', "import icon from '../../tmp/assets/favicon.ico';", 0],
    ['a coverage report under the same tmp/', "import summary from '../../tmp/coverage/coverage-summary.json';", 0],
    ['a directory whose name starts with it', `import data from '../../${PUBLISHED_DATA_DIR}-old/whatever.json';`, 0],
    ['a published file named outside an import', `const path = \`${PUBLISHED_DATA_DIR}/issues.json\`;`, 0],
    ['what replaced them', "import { readPublishedData } from '~/cli/published_data';", 0],
  ])('finds %s', (_case, line, expected) => {
    expect(directImports(line)).toHaveLength(expected);
  });
});
