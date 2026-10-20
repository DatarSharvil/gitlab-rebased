import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { askedFor } from '../testing/asked_for';
import { collectStrings } from '../testing/collect_strings';
import { onePage, withinBound } from '../testing/connections';
import { permissiveDependencies } from '../testing/etl_harness';
import { type DoubleOptions, gitlabDouble } from '../testing/gitlab_double';
import { WORLD, type World, type WorldEpic } from '../testing/world';
import { EpicETLProcessor, type epicsSchema, privateEpicSchema, publicEpicSchema, type UniqueEpic } from './epics_etl';
import { type Epic, epicDetailsQuery, epicNotesQuery } from './epics_fetch';

class TestableEpicETLProcessor extends EpicETLProcessor {
  runTransform(epics: UniqueEpic[]) {
    return this.transform(epics);
  }

  runValidate(data: z.infer<typeof epicsSchema>) {
    return this.validate(data);
  }
}

const anEpic = (overrides: Partial<Epic> = {}): Epic => ({
  id: 'gid://gitlab/Epic/100',
  iid: '1',
  createdAt: '2026-03-01T00:00:00Z',
  closedAt: null,
  author: { username: 'author' },
  state: 'opened',
  title: 'An ordinary epic title',
  webUrl: 'https://gitlab.example.com/groups/open-group/-/epics/1',
  confidential: false,
  participants: withinBound([]),
  labels: withinBound([]),
  notes: onePage([]),
  group: { id: 'gid://gitlab/Group/1', fullPath: 'open-group', visibility: 'public' },
  ...overrides,
});

const aPublishedPublicEpic = (): z.infer<typeof publicEpicSchema> => ({
  epicTypes: ['Authored'],
  id: 'gid://gitlab/Epic/100',
  groupId: 'gid://gitlab/Group/1',
  private: false,
  createdAt: '2026-03-01T00:00:00Z',
  closedAt: null,
  state: 'opened',
  confidential: false,
  commentCount: 0,
  commentCounts: [],
  participantUsernames: [],
  title: 'An ordinary epic title',
  webUrl: 'https://gitlab.example.com/groups/open-group/-/epics/1',
  groupFullPath: 'open-group',
  authorUsername: 'author',
  labels: [],
});

const transform = (epics: Epic[]): Promise<z.infer<typeof epicsSchema>> => {
  const processor = new TestableEpicETLProcessor(permissiveDependencies());
  return processor.runTransform(epics.map((epic) => ({ ...epic, epicTypes: ['Authored' as const] })));
};

const publish = async (epics: Epic[]): Promise<z.infer<typeof epicsSchema>> => {
  const processor = new TestableEpicETLProcessor(permissiveDependencies());
  return processor.runValidate(
    await processor.runTransform(epics.map((epic) => ({ ...epic, epicTypes: ['Authored' as const] }))),
  );
};

describe('publicEpicSchema', () => {
  it('rejects a record whose confidential flag is set', () => {
    expect(publicEpicSchema.safeParse({ ...aPublishedPublicEpic(), confidential: true }).success).toBe(false);
  });
});

describe('EpicETLProcessor.transform', () => {
  it('publishes an ordinary epic from a public group', async () => {
    const { publicEpics, privateEpics } = await transform([anEpic()]);

    expect(privateEpics).toHaveLength(0);
    expect(publicEpics).toHaveLength(1);
    expect(publicEpics[0].title).toBe('An ordinary epic title');
  });

  it('redacts a confidential epic even when its group is public', async () => {
    const confidential = anEpic({
      id: 'gid://gitlab/Epic/200',
      title: 'A confidential epic title',
      confidential: true,
    });

    const { publicEpics, privateEpics } = await transform([confidential]);

    expect(publicEpics).toHaveLength(0);
    expect(privateEpics).toHaveLength(1);

    const published = collectStrings(publicEpics);
    expect(published).not.toContain('A confidential epic title');
  });

  it('redacts an epic whose group is not public, even when the classifier says it is', async () => {
    const closedGroup = anEpic({
      id: 'gid://gitlab/Epic/300',
      title: 'An epic in a closed group',
      group: { id: 'gid://gitlab/Group/2', fullPath: 'closed-group', visibility: 'private' },
    });

    const { publicEpics, privateEpics } = await transform([closedGroup]);

    expect(publicEpics).toHaveLength(0);
    expect(privateEpics).toHaveLength(1);

    const published = collectStrings(publicEpics);
    expect(published).not.toContain('An epic in a closed group');
    expect(published).not.toContain('closed-group');
  });

  it('counts a redacted epic\u2019s comments without naming who wrote them', async () => {
    const confidential = anEpic({
      confidential: true,
      notes: onePage([
        { internal: false, author: { username: 'a-colleague' } },
        { internal: false, author: { username: 'another-colleague' } },
      ]),
    });

    const { privateEpics } = await transform([confidential]);

    expect(privateEpics[0].commentCount).toBe(2);
    expect(collectStrings(privateEpics)).not.toContain('a-colleague');
    expect(collectStrings(privateEpics)).not.toContain('another-colleague');
  });

  it('leaves a member-only note out of a published record entirely', async () => {
    const discussed = anEpic({
      notes: onePage([
        { internal: false, author: { username: 'a-public-commenter' } },
        { internal: true, author: { username: 'a-member' } },
      ]),
    });

    const { publicEpics } = await transform([discussed]);
    const [epic] = publicEpics;

    expect(epic.commentCount).toBe(1);
    expect(epic.commentCounts).toEqual([{ author: 'a-public-commenter', numberOfComments: 1 }]);
    expect(collectStrings(publicEpics)).not.toContain('a-member');
  });

  it('asks for nothing else about a note', () => {
    for (const query of [epicNotesQuery, epicDetailsQuery(1)]) {
      expect(query.replace(/\s+/g, ' ')).toContain('nodes { internal author { username } }');
    }
  });

  // `satisfies` runs no excess-property check through a spread.
  it('produces redacted output the redacted schema accepts', async () => {
    const { privateEpics } = await transform([
      anEpic({
        confidential: true,
        closedAt: '2026-03-03T00:00:00Z',
        participants: withinBound([{ username: 'a-participant' }]),
        labels: withinBound([{ title: 'a-label' }]),
        notes: onePage([{ internal: false, author: { username: 'a-commenter' } }]),
      }),
    ]);

    expect(privateEpics).toHaveLength(1);
    for (const epic of privateEpics) {
      expect(privateEpicSchema.safeParse(epic).error?.issues ?? []).toEqual([]);
    }
  });
});

describe('EpicETLProcessor.validate', () => {
  it('coerces a webUrl that is not an http(s) URL to an empty string', async () => {
    const { publicEpics } = await publish([anEpic({ webUrl: 'javascript:void(alert(origin))' })]);

    expect(publicEpics[0].webUrl).toBe('');
    expect(collectStrings(publicEpics)).not.toContain('javascript:void(alert(origin))');
  });

  it('leaves an ordinary webUrl untouched', async () => {
    const { publicEpics } = await publish([anEpic()]);

    expect(publicEpics[0].webUrl).toBe('https://gitlab.example.com/groups/open-group/-/epics/1');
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
