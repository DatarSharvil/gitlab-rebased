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

const PRINT_WIDTH: number = JSON.parse(readFileSync(join(ROOT, '.prettierrc.json'), 'utf8')).printWidth;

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

const wide = (over: number): string => `// ${'x'.repeat(over - 3)}\nconst a = 1;`;

describe('a comment in a module here', () => {
  it('is one line, the rest of what it would say having somewhere better to be said', () => {
    expect(
      across(overlongIn),
      'one line for a fact about the outside world; everything else goes into a rule\u2019s failure message, a test name, or the merge request description.', // prettier-ignore
    ).toEqual([]);
  });

  it('is one line prettier would not have wrapped, so the one line is a real bound', () => {
    expect(
      across(overWideIn),
      `a comment line is no wider than the ${PRINT_WIDTH} columns prettier wraps code at: cut the sentence rather than wrapping it, and two facts are two comments.`, // prettier-ignore
    ).toEqual([]);
  });

  it('sits on the line it is about, so moving that line takes the fact with it', () => {
    expect(
      across(orphansIn),
      'a comment sits on the line it is about; one above a blank line is about nothing', // prettier-ignore
    ).toEqual([]);
  });

  it('was read off every module, template and spec a person typed here', () => {
    const read = modules().map(({ name }) => name);

    expect(read).toContain('src/service/serving/reports.ts');
    expect(read).toContain('src/web/pages/index.astro');
    expect(read).toContain('src/rules/tree.ts');
    expect(read).toContain('e2e/served_report.spec.ts');
    expect(read).toContain('astro.config.ts');
    expect(read.filter((name) => /\.(css|html|js|mjs|json|md)$/.test(name))).toEqual([]);
    expect(PRINT_WIDTH).toBeGreaterThan(80);
  });

  describe('the detector, on both sides of each bound', () => {
    it.each([
      ['a two-line run', '// the instance answers\n// with a refresh token\nconst a = 1;', 1],
      ['a four-line block', '/**\n * one\n * two\n */\nconst a = 1;', 1],
      ['a two-line markup comment', '<!--\n  a slot\n-->', 1],
      ['not a single line', '// GitLab omits Retry-After from a browser response\nconst a = 1;', 0],
      ['not a one-line block', '/** The cookie the authorisation travels in. */\nconst a = 1;', 0],
      ['not a three-line block', '/**\n * The cookie the authorisation travels in.\n */\nconst a = 1;', 0],
      ['not a one-line markup comment', '<!-- a slot -->', 0],
      ['not a trailing comment', 'const a = 1; // the instance issued it\nconst b = 2; // and so did this', 0],
      ['not a directive run, which is code', '// biome-ignore lint/style/useConst: reassigned\n// @ts-expect-error untyped\nconst a = 1;', 0], // prettier-ignore
      ['not a url in a string', "const at = 'https://gitlab.com';\nconst also = 'https://x';", 0],
      ['not a css block in a template', '<style>\n  .a { color: red; }\n</style>', 0],
      ['not a marker inside a regex, which is code', 'const OPENS = /<!--/;\nconst CLOSES = /-->/;', 0],
    ])('finds %s', (_case, source, expected) => {
      expect(overlongIn(source)).toHaveLength(expected);
    });

    it.each([
      ['a line one column over', wide(PRINT_WIDTH + 1), 1],
      ['not a line exactly at the bound', wide(PRINT_WIDTH), 0],
      ['a wide continuation of a block', `/**\n * ${'x'.repeat(PRINT_WIDTH)}\n */`, 1],
      ['a wide markup comment', `<!-- ${'x'.repeat(PRINT_WIDTH)} -->`, 1],
      ['not a wide line of code', `const at = '${'x'.repeat(PRINT_WIDTH)}';`, 0],
      ['not a wide directive, which is code', `// biome-ignore lint/a: ${'x'.repeat(PRINT_WIDTH)}`, 0],
    ])('finds %s', (_case, source, expected) => {
      expect(overWideIn(source)).toHaveLength(expected);
    });

    it.each([
      ['a comment above a blank line', '// a fact\n\nconst a = 1;', 1],
      ['a one-line block above a blank line', '/** a fact */\n\nconst a = 1;', 1],
      ['a comment at the end of a file', 'const a = 1;\n// a fact', 1],
      ['not one on the line it is about', '// a fact\nconst a = 1;', 0],
      ['not one above another comment', '// a fact\n// biome-ignore lint/a: b\nconst a = 1;', 0],
      ['not a block above a blank line, which the run bound rules', '/**\n * a fact\n */\n\nconst a = 1;', 0],
      ['not a trailing comment above a blank line', 'const a = 1; // a fact\n\nconst b = 2;', 0],
      ['not a directive above a blank line', '// biome-ignore lint/a: b\n\nconst a = 1;', 0],
    ])('finds %s', (_case, source, expected) => {
      expect(orphansIn(source)).toHaveLength(expected);
    });
  });
});
