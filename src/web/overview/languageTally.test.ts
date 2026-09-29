import { describe, expect, it } from 'vitest';
import { publishedCorpus as corpus } from '~/cli/published_data_double';
import { extensionOf } from '~/shared/fileExtension';
import { fileTypeTally } from '../code/fileTypeTally';
import { fields } from '../projections/fields';
import { itemised } from '../projections/population';
import { languageTally } from './languageTally';

describe('languageTally', () => {
  it('counts the files and lines of each language, commonest first', () => {
    const tally = languageTally([
      {
        diffStats: [
          { path: 'src/a.ts', additions: 10, deletions: 1 },
          { path: 'src/b.tsx', additions: 5, deletions: 2 },
          { path: 'README.md', additions: 3, deletions: 0 },
        ],
      },
    ]);

    expect(tally).toEqual([
      { name: 'TypeScript', color: '#3178c6', files: 2, lines: 18 },
      { name: 'Markdown', color: '#083fa1', files: 1, lines: 3 },
    ]);
  });

  it('adds a language up across every merge request it appears in', () => {
    const tally = languageTally([
      { diffStats: [{ path: 'a.rb', additions: 1, deletions: 1 }] },
      { diffStats: [{ path: 'b.rb', additions: 2, deletions: 0 }] },
    ]);

    expect(tally).toEqual([{ name: 'Ruby', color: '#701516', files: 2, lines: 4 }]);
  });

  it('draws an unmapped extension under the safe label rather than dropping it', () => {
    const tally = languageTally([
      {
        diffStats: [
          { path: 'src/pages/index.astro', additions: 4, deletions: 0 },
          { path: 'Gemfile', additions: 1, deletions: 0 },
        ],
      },
    ]);

    expect(tally).toEqual([
      { name: 'astro', color: '#808080', files: 1, lines: 4 },
      { name: 'Other', color: '#808080', files: 1, lines: 1 },
    ]);
  });

  it('buckets paths that differ only in case together', () => {
    const tally = languageTally([
      {
        diffStats: [
          { path: 'src/a.ts', additions: 1, deletions: 0 },
          { path: 'src/B.TS', additions: 1, deletions: 0 },
        ],
      },
    ]);

    expect(tally).toEqual([{ name: 'TypeScript', color: '#3178c6', files: 2, lines: 2 }]);
  });

  it('reads the one field it declares and no other, over a whole corpus', () => {
    const whole = itemised(corpus.authored_merge_requests);

    expect(languageTally(fields(whole, 'diffStats'))).toEqual(languageTally(whole));
    expect(languageTally(whole).length).toBeGreaterThan(0);
  });
});

describe('the treemap and the diff tally', () => {
  it.each([
    ['src/foo.ts', '.ts', 'TypeScript'],
    ['src/Foo.TS', '.ts', 'TypeScript'],
    ['spec/fixtures/api.v2/client.rb', '.rb', 'Ruby'],
    ['x.min.js', '.js', 'JavaScript'],
    ['src/pages/index.astro', '.astro', 'astro'],
    ['Gemfile', '', 'Other'],
  ])('read %j, bucketed under %j, as %s', (path, extension, language) => {
    const diff = { path, additions: 1, deletions: 0 };
    const [treemap] = languageTally([{ diffStats: [diff] }]);
    const [breakdown] = fileTypeTally([{ fileTypeCounts: [{ extension, count: 1 }], diffStats: [diff] }]);

    expect(extensionOf(path)).toBe(extension);
    expect(treemap.name).toBe(language);
    expect(breakdown.language).toBe(language);
    expect(treemap.color).toBe(breakdown.color);
  });
});
