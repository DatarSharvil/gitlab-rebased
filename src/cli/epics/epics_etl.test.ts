import { describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import { GitLabApiClient, type GitLabTransport } from '../client';
import { askedFor } from '../testing/asked_for';
import { collectStrings } from '../testing/collect_strings';
import { onePage } from '../testing/connections';
import { permissiveDependencies } from '../testing/etl_harness';
import {
  EpicETLProcessor,
  type EpicWithType,
  type epicsSchema,
  privateEpicSchema,
  publicEpicSchema,
} from './epics_etl';
import {
  type Epic,
  epicAssignedWorkItemsQuery,
  epicAuthoredQuery,
  epicDetailsQuery,
  epicNotesQuery,
} from './epics_fetch';

class TestableEpicETLProcessor extends EpicETLProcessor {
  runTransform(epics: EpicWithType[]) {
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
  updatedAt: '2026-03-02T00:00:00Z',
  closedAt: null,
  author: { username: 'author' },
  state: 'opened',
  title: 'An ordinary epic title',
  webUrl: 'https://gitlab.example.com/groups/open-group/-/epics/1',
  confidential: false,
  participants: { nodes: [] },
  labels: { nodes: [] },
  notes: { nodes: [] },
  ancestors: { nodes: [] },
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
  ancestors: [],
  participantUsernames: [],
  title: 'An ordinary epic title',
  webUrl: 'https://gitlab.example.com/groups/open-group/-/epics/1',
  groupFullPath: 'open-group',
  authorUsername: 'author',
  labels: [],
});

const transform = (epics: Epic[]): Promise<z.infer<typeof epicsSchema>> => {
  const processor = new TestableEpicETLProcessor(permissiveDependencies());
  return processor.runTransform(epics.map((epic) => ({ ...epic, epicType: 'Authored' as const })));
};

// What `process()` runs: transform, then validate. A schema guard is only worth what the caller
// that reaches it is worth.
const publish = async (epics: Epic[]): Promise<z.infer<typeof epicsSchema>> => {
  const processor = new TestableEpicETLProcessor(permissiveDependencies());
  return processor.runValidate(
    await processor.runTransform(epics.map((epic) => ({ ...epic, epicType: 'Authored' as const }))),
  );
};

describe('publicEpicSchema', () => {
  it('accepts a record whose raw facts are all public', () => {
    expect(publicEpicSchema.safeParse(aPublishedPublicEpic()).success).toBe(true);
  });

  it('rejects a record whose confidential flag is set', () => {
    expect(publicEpicSchema.safeParse({ ...aPublishedPublicEpic(), confidential: true }).success).toBe(false);
  });

  it('rejects a record the classifier marked private', () => {
    expect(publicEpicSchema.safeParse({ ...aPublishedPublicEpic(), private: true }).success).toBe(false);
  });

  it('rejects an ancestor carrying a title or URL', () => {
    const result = publicEpicSchema.safeParse({
      ...aPublishedPublicEpic(),
      ancestors: [{ id: 'gid://gitlab/Epic/9', title: 'An ancestor epic title', webUrl: 'https://example.com' }],
    });
    expect(result.success).toBe(false);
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
    // The stubbed classifier answers public for everything, so the raw-facts branch of `transform`
    // is the only thing that can redact here.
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

  it('keeps ancestor epic titles and URLs out of published output', async () => {
    const withAncestors = anEpic({
      ancestors: {
        nodes: [
          {
            id: 'gid://gitlab/Epic/9',
            title: 'An ancestor epic title',
            webUrl: 'https://gitlab.example.com/groups/closed-group/-/epics/9',
          },
        ],
      },
    });

    const { publicEpics } = await transform([withAncestors]);

    expect(publicEpics).toHaveLength(1);
    expect(publicEpics[0].ancestors).toEqual([{ id: 'gid://gitlab/Epic/9' }]);

    const published = collectStrings(publicEpics);
    expect(published).not.toContain('An ancestor epic title');
    expect(published).not.toContain('https://gitlab.example.com/groups/closed-group/-/epics/9');
  });

  it('counts a redacted epic\u2019s comments without naming who wrote them', async () => {
    const confidential = anEpic({
      confidential: true,
      notes: {
        nodes: [
          { internal: false, author: { username: 'a-colleague' } },
          { internal: false, author: { username: 'another-colleague' } },
        ],
      },
    });

    const { privateEpics } = await transform([confidential]);

    expect(privateEpics[0].commentCount).toBe(2);
    expect(collectStrings(privateEpics)).not.toContain('a-colleague');
    expect(collectStrings(privateEpics)).not.toContain('another-colleague');
  });

  it('leaves a member-only note out of a published record entirely', async () => {
    const discussed = anEpic({
      notes: {
        nodes: [
          { internal: false, author: { username: 'a-public-commenter' } },
          { internal: true, author: { username: 'a-member' } },
        ],
      },
    });

    const { publicEpics } = await transform([discussed]);
    const [epic] = publicEpics;

    expect(epic.commentCount).toBe(1);
    expect(epic.commentCounts).toEqual([{ author: 'a-public-commenter', numberOfComments: 1 }]);
    expect(collectStrings(publicEpics)).not.toContain('a-member');
  });

  it('asks the API which notes are internal', () => {
    expect(epicNotesQuery).toMatch(/\binternal\b/);
  });

  // A field the document selects but no interface declares is unreadable, so nothing
  // else in the build can notice it.
  it('asks for nothing else about a note', () => {
    expect(epicNotesQuery.replace(/\s+/g, ' ')).toContain('nodes { internal author { username } }');
  });

  it('produces output the public schema accepts', async () => {
    const { publicEpics } = await transform([anEpic()]);

    for (const epic of publicEpics) {
      expect(publicEpicSchema.safeParse(epic).success).toBe(true);
    }
  });

  // The redacted branch is built by spreading a shared object, and TypeScript runs no
  // excess-property check through a spread. A key the redacted schema does not declare
  // reaches this record with `compile:cli` green, and its `satisfies` cannot see it. So the
  // fixture fills every field the builder leaves empty: a key written only where one of them
  // is populated is invisible here otherwise.
  it('produces redacted output the redacted schema accepts', async () => {
    const { privateEpics } = await transform([
      anEpic({
        confidential: true,
        closedAt: '2026-03-03T00:00:00Z',
        participants: { nodes: [{ username: 'a-participant' }] },
        labels: { nodes: [{ title: 'a-label' }] },
        notes: { nodes: [{ internal: false, author: { username: 'a-commenter' } }] },
        ancestors: {
          nodes: [
            {
              id: 'gid://gitlab/Epic/9',
              title: 'An ancestor epic title',
              webUrl: 'https://gitlab.example.com/groups/open-group/-/epics/9',
            },
          ],
        },
      }),
    ]);

    expect(privateEpics).toHaveLength(1);
    for (const epic of privateEpics) {
      expect(privateEpicSchema.safeParse(epic).error?.issues ?? []).toEqual([]);
    }
  });
});

describe('privateEpicSchema', () => {
  const aRedactedEpic = () => ({
    epicTypes: ['Authored' as const],
    id: 'gid://gitlab/Epic/100',
    groupId: 'gid://gitlab/Group/1',
    private: true as const,
    createdAt: '2026-03-01T00:00:00Z',
    closedAt: null,
    state: 'opened',
    commentCount: 0,
  });

  it('accepts the shape the processor builds', () => {
    expect(privateEpicSchema.safeParse(aRedactedEpic()).success).toBe(true);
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

/**
 * A group outside the token's reach answers a clean `200` carrying `"group": null`, with no error
 * beside it — so both roots this processor reads through are nullable, and neither the epic list
 * nor the epic details may dereference one.
 */
describe('when a group answers with no group at all', () => {
  const GROUPS = { groups: [{ id: 'gid://gitlab/Group/1', fullPath: 'open-group', visibility: 'public' as const }] };

  const processAgainst = async (gql: GitLabTransport['gql']) => {
    const dependencies = permissiveDependencies();
    const warnings: string[] = [];
    vi.spyOn(dependencies.logger, 'warning').mockImplementation((message: string) => {
      warnings.push(message);
    });

    const client = new GitLabApiClient('test-token', 'https://gitlab.example.com', dependencies.logger, {
      gql,
      rest: () => Promise.reject(new Error('no REST call expected')),
    });

    const published = await new EpicETLProcessor({ ...dependencies, client }).process(GROUPS);
    return { published, warnings };
  };

  const epicRefs = onePage([{ id: 'gid://gitlab/Epic/100', iid: '1', title: 'An ordinary epic title' }]);

  it('collects no epics from it, and finishes the run', async () => {
    const { published, warnings } = await processAgainst(<T>(): Promise<T> => Promise.resolve({ group: null } as T));

    expect(published).toEqual({ publicEpics: [], privateEpics: [] });
    // Two discovery walks, one per epic type, and both answered with no group.
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('2 answered with no project or group');
  });

  it('skips an epic whose details answer with no epic, and keeps the run', async () => {
    const { published, warnings } = await processAgainst(<T>(query: string): Promise<T> => {
      if (query === epicAuthoredQuery) {
        return Promise.resolve({ group: { epics: epicRefs } } as T);
      }
      if (query === epicAssignedWorkItemsQuery) {
        return Promise.resolve({ group: { workItems: onePage([]) } } as T);
      }
      return Promise.resolve({ group: { epic: null } } as T);
    });

    expect(published).toEqual({ publicEpics: [], privateEpics: [] });
    expect(warnings[0]).toContain('1 answered with no project or group');
  });

  it('publishes the epic whose group did answer', async () => {
    const { published } = await processAgainst(<T>(query: string): Promise<T> => {
      if (query === epicAuthoredQuery) {
        return Promise.resolve({ group: { epics: epicRefs } } as T);
      }
      if (query === epicAssignedWorkItemsQuery) {
        return Promise.resolve({ group: { workItems: onePage([]) } } as T);
      }
      if (query === epicNotesQuery) {
        return Promise.resolve({ group: { epic: { notes: onePage([]) } } } as T);
      }
      return Promise.resolve({ group: { epic: anEpic() } } as T);
    });

    expect(published.publicEpics).toHaveLength(1);
    expect(published.publicEpics[0]).toMatchObject({ id: 'gid://gitlab/Epic/100', private: false });
  });
});

/**
 * The same duplication the issue walks have, and one request worse: an epic the subject filed and
 * was then assigned comes back from the author walk and from the work item walk, and its details
 * and its comments are both fetched twice — for a second copy `transform` merges away.
 */
describe('an epic reached as both author and assignee', () => {
  const GROUPS = { groups: [{ id: 'gid://gitlab/Group/1', fullPath: 'open-group', visibility: 'public' as const }] };
  const epicRef = { id: 'gid://gitlab/Epic/100', iid: '1', title: 'An ordinary epic title' };

  const gather = async () => {
    const dependencies = permissiveDependencies();
    const { transport, documents } = askedFor({
      gql: <T>(query: string): Promise<T> => {
        if (query === epicAuthoredQuery) {
          return Promise.resolve({ group: { epics: onePage([epicRef]) } } as T);
        }
        if (query === epicAssignedWorkItemsQuery) {
          // The same epic, addressed as the work item it also is: another id, the same iid, and
          // the iid is what both the details query and the comment walk are keyed by.
          const workItem = { ...epicRef, id: 'gid://gitlab/WorkItem/100' };
          return Promise.resolve({ group: { workItems: onePage([workItem]) } } as T);
        }
        if (query === epicNotesQuery) {
          return Promise.resolve({ group: { epic: { notes: onePage([]) } } } as T);
        }
        return Promise.resolve({ group: { epic: anEpic() } } as T);
      },
      rest: () => Promise.reject(new Error('no REST call expected')),
    });
    const client = new GitLabApiClient('test-token', 'https://gitlab.example.com', dependencies.logger, transport);

    const published = await new EpicETLProcessor({ ...dependencies, client }).process(GROUPS);
    return { published, documents };
  };

  it('has its details fetched once and its comments walked once', async () => {
    const { documents } = await gather();

    expect(documents.filter((document) => document === epicDetailsQuery)).toHaveLength(1);
    expect(documents.filter((document) => document === epicNotesQuery)).toHaveLength(1);
  });

  it('is still published carrying both of the roles that reached it', async () => {
    const { published } = await gather();

    expect(published.publicEpics).toHaveLength(1);
    expect(published.publicEpics[0].epicTypes).toEqual(['Authored', 'Assigned']);
  });
});
