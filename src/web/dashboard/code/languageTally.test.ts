import { describe, expect, it } from 'vitest';
import { publishedCorpus as corpus } from '~/cli/published_data_double';
import { extensionOf } from '~/shared/fileExtension';
import { fields } from '../../projections/fields';
import { itemised } from '../../projections/population';
import { languageTally } from './languageTally';

describe('languageTally', () => {
  it('counts the files and lines of each language, and its share of the files, commonest first', () => {
    const tally = languageTally([
      {
        diffStats: [
          { path: 'src/a.ts', additions: 10, deletions: 1 },
          { path: 'src/b.tsx', additions: 5, deletions: 2 },
          { path: 'README.md', additions: 3, deletions: 0 },
        ],
      },
    ]);

    expect(tally.languages).toEqual([
      { name: 'TypeScript', color: '#3178c6', files: 2, additions: 15, deletions: 3, lines: 18, share: (2 / 3) * 100 },
      { name: 'Markdown', color: '#083fa1', files: 1, additions: 3, deletions: 0, lines: 3, share: (1 / 3) * 100 },
    ]);
  });

  it('counts the changed files across every merge request and language', () => {
    const tally = languageTally([
      { diffStats: [{ path: 'a.rb', additions: 1, deletions: 0 }] },
      {
        diffStats: [
          { path: 'b.rb', additions: 0, deletions: 4 },
          { path: 'c.go', additions: 2, deletions: 2 },
        ],
      },
    ]);

    expect(tally.files).toBe(3);
  });

  it('counts no files where no merge request changed one', () => {
    expect(languageTally([{ diffStats: [] }])).toEqual({ files: 0, languages: [] });
  });

  it('reads the one field it declares and no other, over a whole corpus', () => {
    const whole = itemised(corpus.authored_merge_requests);

    expect(languageTally(fields(whole, 'diffStats'))).toEqual(languageTally(whole));
    expect(languageTally(whole).languages.length).toBeGreaterThan(0);
  });

  it.each([
    ['src/foo.ts', '.ts', 'TypeScript'],
    ['src/Foo.TS', '.ts', 'TypeScript'],
    ['spec/fixtures/api.v2/client.rb', '.rb', 'Ruby'],
    ['x.min.js', '.js', 'JavaScript'],
    ['src/pages/index.astro', '.astro', 'astro'],
    ['Gemfile', '', 'Other'],
  ])('reads %j, bucketed under %j, as %s', (path, extension, language) => {
    const [tally] = languageTally([{ diffStats: [{ path, additions: 1, deletions: 0 }] }]).languages;

    expect(extensionOf(path)).toBe(extension);
    expect(tally.name).toBe(language);
  });
});
