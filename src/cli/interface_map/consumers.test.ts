import { describe, expect, it } from 'vitest';
import { type SourceFile, sourcesOf } from '~/rules/tree';
import { fields } from '~/web/projections/fields';
import { carried, consumption, fieldsOf, type IslandFields, markerCorpus } from './consumers';

const pages = () => sourcesOf('pages').filter(({ name }) => name.endsWith('.astro'));

describe('the marker corpus', () => {
  it('carries the name of each field where its value would be', () => {
    const { corpus } = markerCorpus();

    expect(corpus.issues.publicIssues[0].createdAt).toBe('issues.issues.createdAt');
    expect(corpus.user_info.username).toBe('user_info.user_info.username');
  });

  it('fills both buckets of a family, so a projection reaching one is told from a projection reaching both', () => {
    const { corpus } = markerCorpus();

    expect(corpus.issues.privateIssues[0].issueId).toBe('issues.issues.issueId');
    expect(corpus.network_graph.epics).toHaveLength(2);
  });

  it('registers every field a reader asked for, including one no record carries', () => {
    const { corpus, asked } = markerCorpus();

    fields(corpus.issues.publicIssues, 'title', 'notAField' as 'title');

    expect(asked.get('issues.issues')).toContain('title');
    expect(asked.get('issues.issues')).toContain('notAField');
  });
});

describe('what a value carries', () => {
  it.each([
    ['a bare marker', 'issues.issues.title', ['issues.issues.title']],
    ['one nested in a record', { a: { b: 'issues.issues.title' } }, ['issues.issues.title']],
    ['one in an array of records', [{ a: 'issues.issues.title' }], ['issues.issues.title']],
    ['a count, which reads no field', 4, []],
    ['nothing at all', undefined, []],
  ])('finds %s', (_case, value, expected) => {
    expect([...carried(value)]).toEqual(expected);
  });
});

describe('what the pages hand their islands', () => {
  it('gives every island the fields its projection selected, and no other', async () => {
    const { islands } = await consumption(pages());
    const gauge = islands.find(({ island }) => island === 'ReviewSpeedGauge');

    // The gauge is handed a count of the reviews given rather than the records counted, so the
    // reviewed family reaches it through no field at all.
    expect(gauge?.handed).toEqual([
      {
        projection: 'mergeSpeedSources',
        fields: ['authored_merge_requests.mergeRequests.createdAt', 'authored_merge_requests.mergeRequests.mergedAt'],
      },
    ]);
  });

  it('follows a file a page hands over whole', async () => {
    const { islands } = await consumption(pages());
    const graph = islands.find(({ island }) => island === 'GitLabNetworkGraphFilters');

    expect(graph?.handed.map(({ projection }) => projection)).toEqual([undefined, undefined, undefined, undefined]);
    expect(fieldsOf(graph as IslandFields)).toContain('network_graph.issues.linkedIssueIds');
    expect(fieldsOf(graph as IslandFields)).toContain('run_capabilities.run_capabilities.diffStats');
  });

  // A field an island got from a file handed over whole was selected by no projection, and one it
  // got from a projection was selected by that one. Summing the two over an island credits the
  // capabilities to every projection the same island happened to be handed.
  it('credits each field to the prop that carried it', async () => {
    const { islands } = await consumption(pages());
    const radar = islands.find(({ island }) => island === 'CollaboratorRadar');

    expect(radar?.handed).toHaveLength(1);
    expect(radar?.handed[0].projection).toBe('collaborationSources');

    const heatmap = islands.find(({ island }) => island === 'ContributionHeatmap');
    const capabilities = heatmap?.handed.find(({ projection }) => projection === undefined);

    expect(capabilities?.fields).toContain('run_capabilities.run_capabilities.epics');
    expect(heatmap?.handed.find(({ projection }) => projection === 'activitySources')?.fields).not.toContain(
      'run_capabilities.run_capabilities.epics',
    );
  });

  it('names no field a projection could not have meant', async () => {
    expect((await consumption(pages())).phantom).toEqual([]);
  });

  it('followed every last thing the pages do with the published data', async () => {
    expect((await consumption(pages())).unfollowed).toEqual([]);
  });

  // The rule above passes on a walk that reported nothing, and a walk that followed nothing reports
  // nothing. These are the three ways a page can have published data somewhere this cannot see it.
  describe('says so when it cannot', () => {
    const page = (body: string): SourceFile => ({
      path: '',
      name: 'src/web/pages/code.astro',
      source: `---\nconst { run_capabilities: capabilities } = await readPublishedData();\n---\n${body}\n`,
    });

    it.each([
      ['a binding no island is handed', '<Panel client:only="vue" />', 'reaches no island'],
      ['a prop spelled so it cannot be followed', '<Panel client:only="vue" caps={capabilities?.epics} />', 'names something the page bound'], // prettier-ignore
      ['a component Astro renders on the server', '<Panel caps={capabilities} />', 'renders it on the server'],
    ])('reports %s', async (_case, body, expected) => {
      const { unfollowed } = await consumption([page(body)]);

      expect(unfollowed.filter((report) => report.includes(expected))).toHaveLength(1);
    });

    it('reports nothing for a page it followed whole', async () => {
      expect((await consumption([page('<Panel client:only="vue" caps={capabilities} />')])).unfollowed).toEqual([]);
    });
  });

  it('reached enough of the tree to say so', async () => {
    const { islands, projections } = await consumption(pages());

    expect(islands.length).toBeGreaterThan(15);
    expect(projections.length).toBeGreaterThan(15);
    expect(new Set(islands.map(({ page }) => page)).size).toBe(pages().length);
    expect(islands.filter((island) => fieldsOf(island).length === 0)).toEqual([]);
  });
});
