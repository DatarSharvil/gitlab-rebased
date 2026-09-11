import { describe, expect, it } from 'vitest';
import { publishedCorpus as corpus } from '~/cli/published_data_double';
import { extensionOf } from '~/shared/fileExtension';
import { type FileTypeTally, fileTypeTally } from '../code/fileTypeTally';
import { fields } from '../projections/fields';
import { itemised } from '../projections/population';
import { type LanguageTally, languageTally } from './languageTally';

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

  // The defect behind this one: the treemap dropped every extension its table did not name, so
  // `.astro` — the commonest extension in this repo's own diffs — was a share of the breakdown on
  // the code page and absent from the chart on the overview.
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

  // The reading this states is what the overview page projects a merge request down to before
  // handing it to the treemap. If it reached a second field, the projection would drop it and the
  // figures would move.
  it('reads the one field it declares and no other, over a whole corpus', () => {
    const whole = itemised(corpus.authored_merge_requests);

    expect(languageTally(fields(whole, 'diffStats'))).toEqual(languageTally(whole));
    expect(languageTally(whole).length).toBeGreaterThan(0);
  });
});

/**
 * The two charts attribute the same diff: the treemap off the paths, the breakdown off the
 * extensions the ETL bucketed those paths into. They disagreed on case, on a dot in a directory
 * name and on which of two tables named the language, so one repository drew two readings.
 */
describe('the treemap and the diff tally', () => {
  // The bucket is written out rather than parsed here, so the two readings are checked against a
  // third thing and not against each other.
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

  // Here the buckets are the ETL's own: the corpus is built by running it over generated diffs,
  // whose paths include a shouted extension and a dotted directory for this reason.
  it('agree over a whole corpus, language for language and colour for colour', () => {
    const mergeRequests = itemised(corpus.authored_merge_requests);

    const perLanguage = (tally: readonly FileTypeTally[]): LanguageTally[] => {
      const languages = new Map<string, LanguageTally>();

      for (const row of tally) {
        const current = languages.get(row.language) ?? { name: row.language, color: row.color, files: 0, lines: 0 };
        languages.set(row.language, current);
        current.files += row.count;
        current.lines += row.additions + row.deletions;
      }

      return [...languages.values()].sort((a, b) => b.files - a.files);
    };

    expect(languageTally(mergeRequests)).toEqual(perLanguage(fileTypeTally(mergeRequests)));
    expect(languageTally(mergeRequests).length).toBeGreaterThan(0);
  });
});
