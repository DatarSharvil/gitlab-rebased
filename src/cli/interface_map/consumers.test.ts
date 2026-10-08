import { describe, expect, it } from 'vitest';
import type { SourceFile } from '~/rules/tree';
import { fields } from '~/web/projections/fields';
import { carried, consumption, fieldsOf, type IslandFields, markerCorpus } from './consumers';
import { wiring } from './map';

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
    const { islands } = await consumption(wiring());
    const gauge = islands.find(({ island }) => island === 'ReviewSpeedGauge');

    expect(gauge?.handed).toEqual([
      {
        projection: 'mergeSpeedSources',
        fields: ['authored_merge_requests.mergeRequests.createdAt', 'authored_merge_requests.mergeRequests.mergedAt'],
      },
    ]);
  });

  it('follows a file a page hands over whole', async () => {
    const { islands } = await consumption(wiring());
    const graph = islands.find(({ island }) => island === 'GitLabNetworkGraphFilters');

    expect(graph?.handed.map(({ projection }) => projection)).toEqual([undefined, undefined, undefined, undefined]);
    expect(fieldsOf(graph as IslandFields)).toContain('network_graph.issues.linkedIssueIds');
    expect(fieldsOf(graph as IslandFields)).toContain('run_capabilities.run_capabilities.diffStats');
  });

  it('credits each field to the prop that carried it', async () => {
    const { islands } = await consumption(wiring());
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

  describe('says so when it cannot', () => {
    const page = (body: string): SourceFile => ({
      path: '',
      name: 'src/web/pages/code.astro',
      source: `---\nconst { run_capabilities: capabilities } = await readPublishedData();\n---\n${body}\n`,
    });

    it.each([
      ['a binding no island is handed', '<Panel client:only="vue" />', 'reaches no island'],
      ['a prop spelled so it cannot be followed', '<Panel client:only="vue" caps={capabilities?.epics} />', 'names something the page bound'], // biome-ignore format: one case a line
    ])('reports %s', async (_case, body, expected) => {
      const { unfollowed } = await consumption([page(body)]);

      expect(unfollowed.filter((report) => report.includes(expected))).toHaveLength(1);
    });

    it('reports nothing for a page it followed whole', async () => {
      expect((await consumption([page('<Panel client:only="vue" caps={capabilities} />')])).unfollowed).toEqual([]);
    });
  });

  describe('over a component Astro renders on the server', () => {
    const page = (body: string): SourceFile => ({
      path: '',
      name: 'src/web/pages/code.astro',
      source: `---\nimport NavBar from '../components/NavBar.astro';\nconst published = await readPublishedData();\n---\n${body}\n`,
    });

    it('records what it was handed, rather than reporting a hole', async () => {
      const { islands, unfollowed } = await consumption([page('<NavBar userInfo={published.user_info} />')]);

      expect(unfollowed).toEqual([]);
      expect(islands).toHaveLength(1);
      expect(islands[0].island).toBe('NavBar');
      expect(islands[0].hydrated).toBe(false);
      expect(fieldsOf(islands[0])).toContain('user_info.user_info.username');
    });

    it('records the one field it was handed, where a field is what it was handed', async () => {
      const { islands } = await consumption([page('<NavBar username={published.user_info.username} />')]);

      expect(fieldsOf(islands[0])).toEqual(['user_info.user_info.username']);
    });

    it('follows one the walk reads for itself, rather than crediting it with everything', async () => {
      const shell: SourceFile = {
        path: '',
        name: 'src/web/pages/code.astro',
        source:
          "---\nimport CodeView from '../code/CodeView.astro';\nimport { codeData } from '../projections/codeSources';\nconst data = codeData(await readPublishedData());\n---\n<CodeView data={data} />\n",
      };
      const view: SourceFile = {
        path: '',
        name: 'src/web/code/CodeView.astro',
        source: "---\nimport type { codeData } from '../projections/codeSources';\ntype Props = PageView<typeof codeData>;\nconst { data } = Astro.props;\n---\n<Panel client:only=\"vue\" {...data.ci} />\n", // biome-ignore format: one page source a line
      };
      const { islands, unfollowed } = await consumption([shell, view]);

      expect(unfollowed).toEqual([]);
      expect(islands.map(({ island }) => island)).toEqual(['Panel']);
      expect(islands[0].handed[0].projection).toBe('ciSources');
    });

    it('reports a slice of page data that is no entry of it, rather than crediting it with nothing', async () => {
      const view: SourceFile = {
        path: '',
        name: 'src/web/code/CodeView.astro',
        source: "---\nimport type { codeData } from '../projections/codeSources';\ntype Props = PageView<typeof codeData>;\nconst { data } = Astro.props;\n---\n<Panel client:only=\"vue\" {...data.elsewhere} />\n", // biome-ignore format: one page source a line
      };

      expect((await consumption([view])).unfollowed).toEqual([
        'src/web/code/CodeView.astro → Panel: `data.elsewhere` is no entry of its page data',
      ]);
    });
  });
});
