import { describe, expect, it } from 'vitest';
import { askedFor } from '../testing/asked_for';
import { permissiveDependencies } from '../testing/etl_harness';
import { type DoubleOptions, gitlabDouble } from '../testing/gitlab_double';
import { WORLD, type World, type WorldEpic } from '../testing/world';
import { EpicETLProcessor } from './epics_etl';
import { epicDetailsQuery, epicNotesQuery } from './epics_fetch';

describe('the comments a run asks for', () => {
  it('asks for nothing else about a note', () => {
    for (const query of [epicNotesQuery, epicDetailsQuery(1)]) {
      expect(query.replace(/\s+/g, ' ')).toContain('nodes { internal author { username } }');
    }
  });
});

const GROUPS = { groups: [{ id: WORLD.openGroup.gid, fullPath: WORLD.openGroup.fullPath, visibility: 'public' as const }] }; // biome-ignore format: one group a line

const iidsAsked = (variables: Record<string, unknown>) =>
  Object.entries(variables).flatMap(([name, iid]) => (/^iid\d+$/.test(name) ? [iid] : []));

const gatherOver = async (world: World, options: DoubleOptions = {}) => {
  const { transport, documents, variables } = askedFor(gitlabDouble(options, world));
  const dependencies = permissiveDependencies({}, transport);
  dependencies.gathered.add('groups', GROUPS);

  const published = await new EpicETLProcessor(dependencies).process();
  const detailsAsked = documents.flatMap((document, at) =>
    document.includes('query EpicDetails') ? [iidsAsked(variables[at])] : [],
  );
  return { published, warnings: dependencies.logger.warnings, detailsAsked };
};

const createdOn = (createdAt: string, at: number): WorldEpic => ({
  ...WORLD.epic,
  gid: `gid://gitlab/Epic/${at + 1}`,
  iid: String(at + 1),
  createdAt,
});

describe('the year an epic counts in', () => {
  it('excludes the year before it and the year after it, before asking for any details', async () => {
    const { detailsAsked } = await gatherOver({
      ...WORLD,
      epics: [
        '2025-12-31T23:59:59Z',
        '2026-01-01T00:00:00Z',
        '2026-06-01T12:00:00Z',
        '2026-12-31T23:59:59Z',
        '2027-01-01T00:00:00Z',
      ].map(createdOn),
    });

    expect(detailsAsked).toEqual([['2', '3', '4']]);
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
