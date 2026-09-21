import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from './tree';

const GENERATED = ['doc/generated', 'src/cli/reference/expected', 'src/cli/reference/census.json'];

const read = (file: string): string => readFileSync(join(ROOT, file), 'utf8');

const biomeNegations = (): string[] =>
  (JSON.parse(read('biome.json')).files?.includes ?? [])
    .filter((pattern: string) => pattern.startsWith('!'))
    .map((pattern: string) => pattern.slice(1).replace(/\/$/, ''));

const listed = (file: string): string[] =>
  read(file)
    .split('\n')
    .map((line) => line.trim().replace(/\/$/, ''))
    .filter((line) => line !== '' && !line.startsWith('#'));

const missingFrom = (named: string[]): string[] => GENERATED.filter((path) => !named.includes(path));

describe('what a generator wrote', () => {
  it.each([
    ['biome.json, under files.includes', biomeNegations()],
    ['.prettierignore', listed('.prettierignore')],
    ['.ignore', listed('.ignore')],
  ])('is passed over by %s', (_where, named) => {
    expect(
      missingFrom(named),
      'doc/generated, src/cli/reference/expected and src/cli/reference/census.json are written byte for byte by `pnpm map:generate` and `pnpm reference:capture`. A tool that rewrites one, or a search that reads one, compares the generator against the formatter rather than against itself.',
    ).toEqual([]);
  });
});
