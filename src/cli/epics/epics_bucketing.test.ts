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

  it('redacts a confidential epic even when its group is public', async () => {
    const confidential = anEpic({
      id: 'gid://gitlab/Epic/200',
      title: 'A confidential epic title',
      confidential: true,
    });

    const { publicEpics, privateEpics } = await bucketed([confidential]);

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

    const { publicEpics, privateEpics } = await bucketed([closedGroup]);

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

describe('epicsSchema', () => {
  it('coerces a webUrl that is not an http(s) URL to an empty string', async () => {
    const { publicEpics } = epicsSchema.parse(await bucketed([anEpic({ webUrl: 'javascript:void(alert(origin))' })]));

    expect(publicEpics[0].webUrl).toBe('');
    expect(collectStrings(publicEpics)).not.toContain('javascript:void(alert(origin))');
  });
});
