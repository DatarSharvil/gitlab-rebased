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
  readOn: [{ island: 'ContributionHeatmap', page: 'overview' }],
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
    expect(render(map())).not.toMatch(/nothing reads/i);
  });
});
