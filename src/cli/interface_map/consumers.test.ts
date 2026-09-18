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

    // The gauge is handed a count of the reviews, not the records, so the reviewed family reaches it by no field.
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

  // Summing the two would credit the capabilities to every projection the same island happened to be handed.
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

  it('names no field a projection could not have meant', async () => {
    expect((await consumption(wiring())).phantom).toEqual([]);
  });

  it('followed every last thing the pages do with the published data', async () => {
    expect((await consumption(wiring())).unfollowed).toEqual([]);
  });

  // The rule above passes on a walk that followed nothing: these are the two ways it can miss published data.
  describe('says so when it cannot', () => {
    const page = (body: string): SourceFile => ({
      path: '',
      name: 'src/web/pages/code.astro',
      source: `---\nconst { run_capabilities: capabilities } = await readPublishedData();\n---\n${body}\n`,
    });

    it.each([
      ['a binding no island is handed', '<Panel client:only="vue" />', 'reaches no island'],
      ['a prop spelled so it cannot be followed', '<Panel client:only="vue" caps={capabilities?.epics} />', 'names something the page bound'], // prettier-ignore
    ])('reports %s', async (_case, body, expected) => {
      const { unfollowed } = await consumption([page(body)]);

      expect(unfollowed.filter((report) => report.includes(expected))).toHaveLength(1);
    });

    it('reports nothing for a page it followed whole', async () => {
      expect((await consumption([page('<Panel client:only="vue" caps={capabilities} />')])).unfollowed).toEqual([]);
    });
  });

  // The chrome names the person a page is about and says when the report was gathered, so it is
  // handed fields off the report like any island. Nothing of it is serialised — it is drawn on the
  // server — but what it draws is published, and a row saying so is worth more than a hole.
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

    // A page hands its view the whole report, and the view is walked for itself: crediting it here
    // as well would name it beside every island it renders, on every field there is.
    it('follows one the walk reads for itself, rather than crediting it with everything', async () => {
      const shell: SourceFile = {
        path: '',
        name: 'src/web/pages/code.astro',
        source: "---\nimport CodeView from '../code/CodeView.astro';\nconst published = await readPublishedData();\n---\n<CodeView report={published} />\n", // prettier-ignore
      };
      const view: SourceFile = {
        path: '',
        name: 'src/web/code/CodeView.astro',
        source: "---\nimport { ciSources } from '../projections/codeSources';\nconst { report } = Astro.props;\nconst ci = ciSources(report);\n---\n<Panel client:only=\"vue\" {...ci} />\n", // prettier-ignore
      };
      const { islands, unfollowed } = await consumption([shell, view]);

      expect(unfollowed).toEqual([]);
      expect(islands.map(({ island }) => island)).toEqual(['Panel']);
      expect(islands[0].handed[0].projection).toBe('ciSources');
    });
  });

  it('reached enough of the tree to say so', async () => {
    const { islands, projections } = await consumption(wiring());

    expect(islands.length).toBeGreaterThan(15);
    expect(projections.length).toBeGreaterThan(15);
    // Every page of the site is in the account, whether the walk reached it as a page or as the
    // view it renders: a page missing from here is a page the map says nothing about.
    expect(new Set(islands.map(({ page }) => page)).size).toBe(wiring().length);
    expect(islands.filter((island) => fieldsOf(island).length === 0)).toEqual([]);
  });
});
