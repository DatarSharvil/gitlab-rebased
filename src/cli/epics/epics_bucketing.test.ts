import { describe, expect, it } from 'vitest';
import { bucket } from '../publishability/buckets';
import { EVERYTHING_PUBLIC } from '../testing/classifier';
import { collectStrings } from '../testing/collect_strings';
import { onePage, withinBound } from '../testing/connections';
import { EPICS, epicsSchema, publicEpicSchema } from './epics_bucketing';
import type { Epic } from './epics_fetch';

const anEpic = (overrides: Partial<Epic> = {}): Epic => ({
  id: 'gid://gitlab/Epic/100',
  iid: '1',
  createdAt: '2026-03-01T00:00:00Z',
  closedAt: null,
  state: 'opened',
  title: 'An ordinary epic title',
  webUrl: 'https://gitlab.example.com/groups/open-group/-/epics/1',
  confidential: false,
  labels: withinBound([]),
  notes: onePage([]),
  group: { id: 'gid://gitlab/Group/1', fullPath: 'open-group', visibility: 'public' },
  ...overrides,
});

const bucketed = async (epics: Epic[]) => {
  const authored = epics.map((epic) => ({ ...epic, epicTypes: ['Authored' as const] }));
  const { publicBucket, privateBucket } = await bucket(authored, EPICS, EVERYTHING_PUBLIC);

  return { publicEpics: publicBucket, privateEpics: privateBucket };
};

describe('publicEpicSchema', () => {
  it('rejects a record whose confidential flag is set', async () => {
    const { publicEpics } = await bucketed([anEpic()]);

    expect(publicEpicSchema.safeParse({ ...publicEpics[0], confidential: true }).success).toBe(false);
  });
});

describe('EPICS', () => {
  it('publishes an ordinary epic from a public group', async () => {
    const { publicEpics, privateEpics } = await bucketed([anEpic()]);

    expect(privateEpics).toHaveLength(0);
    expect(publicEpics).toHaveLength(1);
    expect(publicEpics[0].title).toBe('An ordinary epic title');
  });

  it.each<[string, Partial<Epic>, string]>([
    ['the title of a confidential one', { confidential: true }, 'An ordinary epic title'],
    ['the title of one of a group that is not public', { group: { id: 'gid://gitlab/Group/2', fullPath: 'closed-group', visibility: 'private' } }, 'An ordinary epic title'], // biome-ignore format: one case a line
    ['a webUrl that is not an http(s) URL', { webUrl: 'javascript:void(alert(origin))' }, 'javascript:void(alert(origin))'], // biome-ignore format: one case a line
  ])('withholds %s', async (_case, overrides, withheld) => {
    const published = epicsSchema.parse(await bucketed([anEpic(overrides)]));

    expect(published.publicEpics.length + published.privateEpics.length).toBe(1);
    expect(collectStrings(published)).not.toContain(withheld);
  });

  it('counts a redacted epic\u2019s comments without naming who wrote them', async () => {
    const confidential = anEpic({
      confidential: true,
      notes: onePage([
        { internal: false, author: { username: 'a-colleague' } },
        { internal: false, author: { username: 'another-colleague' } },
      ]),
    });

    const { privateEpics } = await bucketed([confidential]);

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

    const { publicEpics } = await bucketed([discussed]);
    const [epic] = publicEpics;

    expect(epic.commentCount).toBe(1);
    expect(epic.commentCounts).toEqual([{ author: 'a-public-commenter', numberOfComments: 1 }]);
    expect(collectStrings(publicEpics)).not.toContain('a-member');
  });
});
