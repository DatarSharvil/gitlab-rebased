import { describe, expect, it } from 'vitest';
import { PUBLISHED_DATA_DIR } from '~/cli/published_data';
import { PUBLISHED_FILES } from '~/cli/published_files';
import { importsOf, sourcesOf, tally } from './tree';

const isPublished = (specifier: string): boolean => {
  const path = specifier.split(/[?#]/)[0];
  const fileName = path.split('/').at(-1);
  return `/${path}`.includes(`/${PUBLISHED_DATA_DIR}/`) || PUBLISHED_FILES.some((file) => fileName === `${file}.json`);
};

const directImports = (source: string): string[] =>
  importsOf(source)
    .map(({ specifier }) => specifier)
    .filter(isPublished);

describe('the source tree', () => {
  it('imports a published file nowhere, so `readPublishedData` is the only way one reaches a page', () => {
    expect(sourcesOf('compiled').length).toBeGreaterThan(100);
    expect(tally(sourcesOf('compiled'), ({ source }) => directImports(source).length)).toEqual({});
  });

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
    ['a copy kept outside the output directory', `import data from '${elsewhere('issues')}';`, 1],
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
