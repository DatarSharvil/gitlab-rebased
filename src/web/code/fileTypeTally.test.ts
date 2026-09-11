import { describe, expect, it } from 'vitest';
import { publishedCorpus as corpus } from '~/cli/published_data_double';
import { fields } from '../projections/fields';
import { itemised } from '../projections/population';
import { fileTypeTally } from './fileTypeTally';

describe('fileTypeTally', () => {
  it('counts the files of an extension and the lines of every diff that has it', () => {
    const tally = fileTypeTally([
      {
        fileTypeCounts: [
          { extension: '.ts', count: 2 },
          { extension: '.md', count: 1 },
        ],
        diffStats: [
          { path: 'src/a.ts', additions: 10, deletions: 1 },
          { path: 'src/b.ts', additions: 5, deletions: 2 },
          { path: 'README.md', additions: 3, deletions: 0 },
        ],
      },
    ]);

    expect(tally).toEqual([
      { extension: '.ts', count: 2, additions: 15, deletions: 3, total: 18, additionShare: (15 / 18) * 100, language: 'TypeScript', color: '#3178c6' }, // prettier-ignore
      { extension: '.md', count: 1, additions: 3, deletions: 0, total: 3, additionShare: 100, language: 'Markdown', color: '#083fa1' }, // prettier-ignore
    ]);
  });

  // The share is what the breakdown prints beside each language, and an extension whose files were
  // all moved rather than edited changes no line at all.
  it('reports no addition share for an extension with nothing changed under it', () => {
    const tally = fileTypeTally([
      { fileTypeCounts: [{ extension: '.ts', count: 1 }], diffStats: [{ path: 'a.ts', additions: 0, deletions: 0 }] },
    ]);

    expect(tally).toEqual([
      { extension: '.ts', count: 1, additions: 0, deletions: 0, total: 0, additionShare: 0, language: 'TypeScript', color: '#3178c6' }, // prettier-ignore
    ]);
  });

  it('adds up an extension across every merge request it appears in, commonest first', () => {
    const tally = fileTypeTally([
      {
        fileTypeCounts: [{ extension: '.md', count: 1 }],
        diffStats: [{ path: 'README.md', additions: 4, deletions: 0 }],
      },
      {
        fileTypeCounts: [{ extension: '.ts', count: 2 }],
        diffStats: [
          { path: 'a.ts', additions: 1, deletions: 1 },
          { path: 'b.ts', additions: 1, deletions: 1 },
        ],
      },
    ]);

    expect(tally.map((stat) => stat.extension)).toEqual(['.ts', '.md']);
    expect(tally).toContainEqual(expect.objectContaining({ extension: '.md', count: 1, additions: 4, deletions: 0 }));
  });

  // The reading this states is what a page projects a merge request down to before handing it to
  // the two islands that tally file types. If it reached a third field, the projection would drop
  // it and the figures would move.
  it('reads the two fields it declares and no other, over a whole corpus', () => {
    const whole = itemised(corpus.authored_merge_requests);
    const projected = fields(whole, 'fileTypeCounts', 'diffStats');

    expect(fileTypeTally(projected)).toEqual(fileTypeTally(whole));
    expect(fileTypeTally(whole).length).toBeGreaterThan(0);
  });
});
