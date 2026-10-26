import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { filesOf, ROOT, type SourceFile } from './tree';

const A_MODULE = /\.(ts|vue|astro)$/;

/** A directive is code: the compiler and the linters read it. */
const A_DIRECTIVE = /biome-ignore|eslint-disable|@ts-expect-error|@ts-ignore|^#!/;

const A_LINE_COMMENT = /^\s*\/\//;
const OPENS_A_BLOCK = /^\s*\/\*/;
const CLOSES_A_BLOCK = /\*\//;
const OPENS_MARKUP = /^\s*<!--/;
const CLOSES_MARKUP = /-->/;
const A_ONE_LINE_BLOCK = /^\s*\/\*.*\*\/\s*$/;
const ANY_COMMENT_LINE = /^\s*(\/\/|\/\*|\*|<!--)/;

/** A run of one is a fact; a run of two is a story. A block counts its delimiters. */
const LONGEST_RUN = 1;
const LONGEST_BLOCK = 3;
const LONGEST_MARKUP = 1;

const PRINT_WIDTH: number = JSON.parse(readFileSync(join(ROOT, 'biome.json'), 'utf8')).formatter.lineWidth;

interface Found {
  readonly line: number;
  readonly first: string;
}

const at = (lines: readonly string[], index: number): Found => ({
  line: index + 1,
  first: (lines[index] ?? '').trim(),
});

const overlongIn = (source: string): Found[] => {
  const lines = source.split('\n');
  const found: Found[] = [];
  let index = 0;

  const take = (opens: RegExp, closes: RegExp, longest: number): boolean => {
    if (!opens.test(lines[index] ?? '')) return false;

    const from = index;
    while (index < lines.length && !closes.test(lines[index] ?? '')) index += 1;

    if (index - from + 1 > longest) found.push(at(lines, from));
    index += 1;

    return true;
  };

  while (index < lines.length) {
    const line = lines[index] ?? '';

    if (A_DIRECTIVE.test(line)) {
      index += 1;
      continue;
    }
    if (take(OPENS_A_BLOCK, CLOSES_A_BLOCK, LONGEST_BLOCK)) continue;
    if (take(OPENS_MARKUP, CLOSES_MARKUP, LONGEST_MARKUP)) continue;

    if (A_LINE_COMMENT.test(line)) {
      const from = index;
      while (index < lines.length && A_LINE_COMMENT.test(lines[index] ?? '') && !A_DIRECTIVE.test(lines[index] ?? ''))
        index += 1;

      if (index - from > LONGEST_RUN) found.push(at(lines, from));
      continue;
    }
    index += 1;
  }

  return found;
};

const overWideIn = (source: string): Found[] => {
  const lines = source.split('\n');

  return lines.flatMap((line, index) =>
    !A_DIRECTIVE.test(line) && ANY_COMMENT_LINE.test(line) && line.length > PRINT_WIDTH ? [at(lines, index)] : [],
  );
};

const orphansIn = (source: string): Found[] => {
  const lines = source.split('\n');

  return lines.flatMap((line, index) => {
    if (A_DIRECTIVE.test(line)) return [];
    if (!A_LINE_COMMENT.test(line) && !A_ONE_LINE_BLOCK.test(line)) return [];

    const next = lines[index + 1];

    return next === undefined || next.trim() === '' ? [at(lines, index)] : [];
  });
};

const modules = (): readonly SourceFile[] => filesOf('written').filter(({ name }) => A_MODULE.test(name));

const across = (find: (source: string) => Found[]): string[] =>
  modules().flatMap(({ name, source }) => find(source).map(({ line, first }) => `${name}:${line}: ${first}`));

describe('a comment in a module here', () => {
  it('is one line, the rest of what it would say having somewhere better to be said', () => {
    expect(modules().length).toBeGreaterThan(100);
    expect(
      across(overlongIn),
      'one line for a fact about the outside world; everything else goes into a rule\u2019s failure message, a test name, or the merge request description.',
    ).toEqual([]);
  });

  it('is one line the formatter would not have wrapped, so the one line is a real bound', () => {
    expect(
      across(overWideIn),
      `a comment line is no wider than the ${PRINT_WIDTH} columns the formatter wraps code at: cut the sentence rather than wrapping it, and two facts are two comments.`,
    ).toEqual([]);
  });

  it('sits on the line it is about, so moving that line takes the fact with it', () => {
    expect(
      across(orphansIn),
      'a comment sits on the line it is about; one above a blank line is about nothing',
    ).toEqual([]);
  });
});
