import { describe, expect, it } from 'vitest';
import type { InterfaceMap } from './map';
import { render } from './render';

const row = (over: Partial<InterfaceMap['files'][number]['rows'][number]> = {}) => ({
  collection: 'issues',
  field: 'createdAt',
  buckets: ['public', 'private'] as ('public' | 'private')[],
  fetched: 'The issues connection on the user',
  cost: 'free' as const,
  takenBy: ['activitySources'],
  islands: ['ContributionHeatmap'],
  ...over,
});

const map = (over: Partial<InterfaceMap> = {}): InterfaceMap => ({
  files: [{ file: 'issues', requests: 102, rows: [row()] }],
  islands: [
    {
      island: 'ContributionHeatmap',
      page: 'overview',
      hydrated: true,
      takenBy: ['activitySources'],
      files: ['issues'],
      fields: 2,
      requests: 102,
    },
  ],
  total: 2564,
  unread: [],
  phantom: [],
  projections: ['activitySources'],
  unfollowed: [],
  ...over,
});

describe('the rendered map', () => {
  it('names a field nothing reads, which is the finding this document exists to surface', () => {
    const rendered = render(map({ unread: ['issues.issues.issueId'] }));

    expect(rendered).toContain('issues.issues.issueId');
    // And says nothing at all where there is nothing to report.
    expect(render(map())).not.toMatch(/nothing reads/i);
  });

  it('ends in one newline, as a file prettier is not formatting still has to', () => {
    expect(render(map()).endsWith('\n')).toBe(true);
    expect(render(map()).endsWith('\n\n')).toBe(false);
  });
});
