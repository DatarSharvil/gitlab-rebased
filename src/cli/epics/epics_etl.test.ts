import { describe, expect, it } from 'vitest';
import type { GitLabTransport } from '../client';
import { requestLabel } from '../run/request_failure';
import { askedFor } from '../testing/asked_for';
import { permissiveDependencies } from '../testing/etl_harness';
import { type DoubleOptions, gitlabDouble } from '../testing/gitlab_double';
import { WORLD, type World, type WorldEpic } from '../testing/world';
import { EpicETLProcessor } from './epics_etl';
import { askedForEpicDetails, epicNotesQuery } from './epics_fetch';

describe('the comments a run asks for', () => {
  it('asks for nothing else about a note', () => {
    for (const query of [epicNotesQuery, askedForEpicDetails('', []).query]) {
      expect(query.replace(/\s+/g, ' ')).toContain('nodes { internal author { username } }');
    }
  });
});

const GROUPS = { groups: [WORLD.openGroup, WORLD.closedGroup].map(({ gid, fullPath }) => ({ id: gid, fullPath, visibility: 'public' as const })) }; // biome-ignore format: one group a line

const gatherOver = async (world: World, options: DoubleOptions = {}, through = (double: GitLabTransport) => double) => {
  const { transport, documents, variables } = askedFor(through(gitlabDouble(options, world)));
  const dependencies = permissiveDependencies({}, transport);
  dependencies.gathered.add('groups', GROUPS);

  const published = await new EpicETLProcessor(dependencies).process();
  const detailsAsked = documents.flatMap((document, at) =>
    document.includes('query EpicDetails') ? [variables[at].iids] : [],
  );
  const walks = documents
    .map((document) => requestLabel({ gql: document }))
    .filter((label) => label.includes('EpicsAs'));
  return { published, warnings: dependencies.logger.warnings, detailsAsked, walks };
};

const createdOn = (createdAt: string, at: number): WorldEpic => ({
  ...WORLD.epic,
  gid: `gid://gitlab/Epic/${at + 1}`,
  iid: String(at + 1),
  createdAt,
});

describe('the year an epic counts in', () => {
  it.each(['Authored', 'Assigned'] as const)(
    'excludes the year before it and the year after it, before asking for any details: %s',
    async (variant) => {
      const { detailsAsked } = await gatherOver({
        ...WORLD,
        epics: [
          '2025-12-31T23:59:59Z',
          '2026-01-01T00:00:00Z',
          '2026-06-01T12:00:00Z',
          '2026-12-31T23:59:59Z',
          '2027-01-01T00:00:00Z',
        ].map((createdAt, at) => ({ ...createdOn(createdAt, at), variant })),
      });

      expect(detailsAsked).toEqual([['2', '3', '4']]);
    },
  );
});

describe('the groups epics are walked in', () => {
  it('are asked for together, and walked on alone where a page promised more', async () => {
    const pastAPage = Array.from({ length: 101 }, (_, at) => createdOn('2026-06-01T00:00:00Z', at));

    const { published, walks } = await gatherOver({ ...WORLD, epics: pastAPage });

    expect(published.publicEpics).toHaveLength(pastAPage.length);
    expect(walks.sort()).toEqual(['GQL (EpicsAsAuthor)', 'GQL (EpicsAsAuthor)', 'GQL (EpicsAsWorkItemAssignee)']);
  });
});

/** A group outside the token's reach answers a clean `200` carrying `"group": null`, with no error beside it. */
describe('when a group answers with no group at all', () => {
  it('collects no epics from it, and finishes the run', async () => {
    const { published, warnings } = await gatherOver(WORLD, { unreachable: [WORLD.openGroup] });

    expect(published).toEqual({ publicEpics: [], privateEpics: [] });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('2 answered with no project or group');
  });

  it('collects no epics from a group whose connection answers null, and finishes the run', async () => {
    const withoutConnections = (double: GitLabTransport): GitLabTransport => ({
      ...double,
      gql: async <T>(query: string, variables: Record<string, unknown>, signal: AbortSignal) => {
        const answer = await double.gql<Record<string, object | null>>(query, variables, signal);
        if (!query.includes('fragment Walked')) return answer as T;
        return Object.fromEntries(Object.entries(answer).map(([alias, group]) => [alias, group && { ...group, walked: null }])) as T; // biome-ignore format: one group a line
      },
    });

    const { published } = await gatherOver(WORLD, {}, withoutConnections);

    expect(published).toEqual({ publicEpics: [], privateEpics: [] });
  });

  it('skips an epic whose details answer with no epic, and keeps the run', async () => {
    const { published, warnings } = await gatherOver(WORLD, { unreachable: [WORLD.epic] });

    expect(published).toEqual({ publicEpics: [], privateEpics: [] });
    expect(warnings[0]).toContain('1 answered with no project or group');
  });
});

describe('an epic reached as both author and assignee', () => {
  it('is asked about once, and published carrying both of the roles that reached it', async () => {
    const { published, detailsAsked } = await gatherOver({
      ...WORLD,
      epics: [WORLD.epic, { ...WORLD.epic, variant: 'Assigned' }],
    });

    expect(detailsAsked).toEqual([[WORLD.epic.iid]]);
    expect(published.publicEpics).toHaveLength(1);
    expect(published.publicEpics[0].epicTypes).toEqual(['Authored', 'Assigned']);
  });
});
