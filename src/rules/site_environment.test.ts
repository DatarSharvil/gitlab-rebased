import { describe, expect, it } from 'vitest';
import { type SourceFile, sourcesOf } from './tree';

/** The one module that writes the `.env` Astro inlines into the pages. */
const WRITER = 'src/cli/dot_env.ts';

/** A key of the object `saveToDotEnv` writes, which is the only place one is named bare. */
const WRITTEN = /^\s+(PUBLIC_[A-Z\d_]+):/gm;

const READ = /(?:import\.meta|process)\.env\.(PUBLIC_[A-Z\d_]+)/g;

const keysIn = (pattern: RegExp, files: readonly SourceFile[]): string[] =>
  [...new Set(files.flatMap(({ source }) => [...source.matchAll(pattern)].map(([, key]) => key)))].sort();

const writer = (): SourceFile => {
  const found = sourcesOf('cli').find(({ name }) => name === WRITER);

  if (!found) throw new Error(`${WRITER} is not in the tree: the module that writes .env has moved`);
  return found;
};

describe('the variables the CLI writes into .env', () => {
  const writtenKeys = keysIn(WRITTEN, [writer()]);
  const readKeys = keysIn(READ, sourcesOf('compiled'));

  it('are read, so no run publishes a value for nobody', () => {
    expect(writtenKeys.filter((key) => !readKeys.includes(key))).toEqual([]);
  });

  it('are every variable the site reads, so no page inlines an undefined', () => {
    expect(readKeys.filter((key) => !writtenKeys.includes(key))).toEqual([]);
  });

  it('were read off the writer, and the reads off the whole compiled tree, to say so', () => {
    expect(writtenKeys).toContain('PUBLIC_GITLAB_USERNAME');
    expect(readKeys).toContain('PUBLIC_LAST_RUN_DATE');
    expect(sourcesOf('compiled').length).toBeGreaterThan(100);
  });

  it.each([
    ['the key of a written variable', WRITTEN, '    PUBLIC_GITLAB_YEAR: config.year,', 1],
    ['not one named in prose', WRITTEN, '// The site filters every chart by PUBLIC_GITLAB_YEAR', 0],
    ['a read inlined into a template', READ, 'const year = import.meta.env.PUBLIC_GITLAB_YEAR;', 1],
    ['a read taken by an integration', READ, 'const username = process.env.PUBLIC_GITLAB_USERNAME;', 1],
    ['a read handed to an island', READ, 'instanceUrl={import.meta.env.PUBLIC_GITLAB_INSTANCE_URL}', 1],
    ['not a key named in prose', READ, '// The site filters every chart by PUBLIC_GITLAB_YEAR', 0],
  ])('finds %s, %i times', (_case, pattern, line, expected) => {
    expect([...line.matchAll(pattern)]).toHaveLength(expected);
  });
});
