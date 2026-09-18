import { describe, expect, it } from 'vitest';
import type { InterfaceMap } from './map';
import { GENERATED_BY, render } from './render';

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
  it('says it is generated, and by what', () => {
    expect(render(map())).toContain(GENERATED_BY);
    expect(render(map())).toMatch(/do not edit/i);
  });

  it('gives each file a section carrying what the reference run spent on it', () => {
    expect(render(map())).toContain('### `issues` — 102 API requests');
    expect(render(map({ files: [{ file: 'user_info', requests: 1, rows: [] }] }))).toContain('— 1 API request\n');
    expect(render(map())).toContain('2564');
  });

  it('names in one row the field, its buckets, how it is fetched, what that costs and who takes it', () => {
    expect(render(map())).toContain(
      '| `createdAt` | public, private | The issues connection on the user | free | `activitySources` | `ContributionHeatmap` |', // prettier-ignore
    );
  });

  it('says which bucket carries a field only one of them does', () => {
    const one = map({ files: [{ file: 'issues', requests: 102, rows: [row({ buckets: ['public'] })] }] });

    expect(render(one)).toContain('| `createdAt` | public |');
  });

  it('says a field is in neither, for a file with no private half to withhold', () => {
    const flat = map({ files: [{ file: 'user_info', requests: 1, rows: [row({ buckets: [] })] }] });

    expect(render(flat)).toContain('| `createdAt` | — |');
  });

  it('names the collection where a file publishes more than one', () => {
    const graph = map({
      files: [
        {
          file: 'network_graph',
          requests: 536,
          rows: [row({ collection: 'epics' }), row({ collection: 'issues' })],
        },
      ],
    });

    expect(render(graph)).toContain('**`epics`**');
    expect(render(graph)).toContain('**`issues`**');
    // A file with one collection has nothing to tell apart, and says nothing.
    expect(render(map())).not.toContain('**`issues`**');
  });

  it('reads grouped by island, where a chart is one row and its cost is the files it reads', () => {
    expect(render(map())).toContain('| `ContributionHeatmap` | overview | browser | `activitySources` | `issues` | 2 | 102 |'); // prettier-ignore
  });

  // What the chrome draws is published as surely as what an island serialises, and it is drawn
  // from fields off the report: a row that said nothing of the difference would read as an island.
  it('says of each consumer where Astro renders it', () => {
    const chrome = map({ islands: [{ ...map().islands[0], island: 'NavBar', hydrated: false }] });

    expect(render(chrome)).toContain('| `NavBar` | overview | server |');
    expect(render(chrome)).toMatch(/publishes what\s+it draws rather than its props/);
  });

  it('says a handed-whole row names who was passed the file, not who shows the field', () => {
    expect(render(map())).toContain('rather than every island that shows the field');
  });

  it('says a file only one island reads still saves less than its count', () => {
    expect(render(map())).toContain('the processors share a project and group cache');
  });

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
