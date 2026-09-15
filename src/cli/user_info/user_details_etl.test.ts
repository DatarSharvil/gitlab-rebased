import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { askedFor } from '../testing/asked_for';
import { collectStrings } from '../testing/collect_strings';
import { onePage, PAGE_SIZE } from '../testing/connections';
import { type ETLDependencies, liveDependencies, permissiveDependencies, testConfig } from '../testing/etl_harness';
import { gitlabDouble } from '../testing/gitlab_double';
import { openProjects, WORLD } from '../testing/world';
import { UserDetailsETLProcessor, userDetailsOutputSchema } from './user_details_etl';
import type { StarredProject, UserDetailsResponse } from './user_details_fetch';

type UserNode = UserDetailsResponse['users']['nodes'][number];

class TestableUserDetailsETLProcessor extends UserDetailsETLProcessor {
  runTransform(nodes: UserNode[]) {
    return this.transform({
      usernames: new Set(nodes.map((node) => node.username)),
      collaborators: nodes.map((node) => ({ ...node, starred: node.starredProjects.nodes })),
    });
  }

  runExtract() {
    return this.extract();
  }

  async runExtractAndTransform() {
    return this.transform(await this.extract());
  }
}

const aUser = (overrides: Partial<UserNode> = {}): UserNode => ({
  username: 'collaborator',
  bio: null,
  avatarUrl: '/uploads/-/system/user/avatar/2731/avatar.png',
  createdAt: '2020-06-02T11:04:00Z',
  starredProjects: onePage([]),
  groupCount: 3,
  jobTitle: null,
  organization: null,
  ...overrides,
});

const aStarredProject = (overrides: Partial<StarredProject> = {}): StarredProject => ({
  id: 'gid://gitlab/Project/1',
  name: 'Open Project',
  fullPath: 'open-group/open-project',
  visibility: 'public',
  group: { id: 'gid://gitlab/Group/1', fullPath: 'open-group', visibility: 'public' },
  ...overrides,
});

/** The reader's own profile, which every other list in this file is taken against. */
const theReader = (starred: StarredProject[]): UserNode =>
  aUser({ username: testConfig().username, starredProjects: onePage(starred) });

const processorFor = (nodes: UserNode[], dependencies: ETLDependencies = permissiveDependencies()) => {
  const processor = new TestableUserDetailsETLProcessor(dependencies);
  return processor.runTransform(nodes);
};

const publishedStars = async (nodes: UserNode[], dependencies?: ETLDependencies) => {
  const { users } = await processorFor(nodes, dependencies);
  return new Map(users.map((user) => [user.username, user.starredProjects]));
};

/** Only what the two share is settled at all, so a case about the verdict has to be one the reader shares. */
const starredProjectsOf = async (nodes: StarredProject[], dependencies?: ETLDependencies) =>
  (await publishedStars([theReader(nodes), aUser({ starredProjects: onePage(nodes) })], dependencies)).get('collaborator'); // prettier-ignore

describe('UserDetailsETLProcessor', () => {
  it('resolves an avatar the instance serves against the instance', async () => {
    const { users } = await processorFor([aUser()]);

    expect(users[0]?.avatarUrl).toBe('https://gitlab.example.com/uploads/-/system/user/avatar/2731/avatar.png');
  });

  it.each([
    ['gravatar', 'https://secure.gravatar.com/avatar/2b2045861e8f3755438f420bda935dd0e35e77d2a?s=80&d=identicon'],
    ['libravatar', 'https://seccdn.libravatar.org/avatar/352640c402f5221fc7f0e4372926a324a75971c2?s=80&d=identicon'],
    ['a host holding the address in the clear', 'https://avatars.example.net/?email=someone%40example.com'],
  ])('publishes no trace of an avatar derived from an address — %s', async (_name, avatarUrl) => {
    const { users } = await processorFor([aUser({ avatarUrl })]);

    expect(users[0]?.avatarUrl).toBeNull();
    expect(collectStrings(users).join('\n')).not.toContain('2b2045861e8f3755438f420bda935dd0e35e77d2a');
    expect(collectStrings(users).join('\n')).not.toContain('352640c402f5221fc7f0e4372926a324a75971c2');
    expect(collectStrings(users).join('\n')).not.toContain('someone%40example.com');
  });

  it('keeps every other profile field a person entered themselves', async () => {
    const { users } = await processorFor([
      aUser({
        avatarUrl: 'https://secure.gravatar.com/avatar/2b2045861e8f3755438f420bda935dd0e35e77d2a',
        bio: 'Ordinary bio',
        jobTitle: 'Ordinary job title',
        organization: 'Ordinary organization',
      }),
    ]);

    expect(users[0]).toMatchObject({
      username: 'collaborator',
      bio: 'Ordinary bio',
      jobTitle: 'Ordinary job title',
      organization: 'Ordinary organization',
      createdAt: '2020-06-02T11:04:00Z',
      groupCount: 3,
    });
  });

  it('survives an instance that serves no avatar at all, which two public instances do', async () => {
    const { users } = await processorFor([aUser({ avatarUrl: null })]);

    expect(users[0]?.avatarUrl).toBeNull();
    expect(userDetailsOutputSchema.safeParse({ users }).success).toBe(true);
  });
});

// Somebody else's reading list, and there is no private bucket for a star: one the run cannot publish is dropped.
describe('a collaborator’s starred projects', () => {
  it('publishes the name and path of one whose project and group are both public', async () => {
    expect(await starredProjectsOf([aStarredProject()])).toEqual([
      { name: 'Open Project', fullPath: 'open-group/open-project' },
    ]);
  });

  it('publishes one in no group at all, which a personal namespace project is', async () => {
    expect(await starredProjectsOf([aStarredProject({ fullPath: 'someone/toy', group: null })])).toEqual([
      { name: 'Open Project', fullPath: 'someone/toy' },
    ]);
  });

  it('addresses its project and its group the way a project names them', async () => {
    const dependencies = permissiveDependencies();
    const askedTheProject = vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings');
    const askedTheGroup = vi.spyOn(dependencies.groupInfoClient, 'isGroupVisible');

    await starredProjectsOf([aStarredProject()], dependencies);

    expect(askedTheProject).toHaveBeenCalledWith('open-group/open-project', 'fullPath');
    expect(askedTheGroup).toHaveBeenCalledWith('open-group', 'fullPath');
  });

  // The verdict comes first and the raw facts narrow it; settling on a raw fact would restate the check order.
  it('asks for a verdict on a star its own raw facts already redact', async () => {
    const dependencies = permissiveDependencies();
    const askedTheProject = vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings');

    await starredProjectsOf([aStarredProject({ visibility: 'private' })], dependencies);

    expect(askedTheProject).toHaveBeenCalledWith('open-group/open-project', 'fullPath');
  });

  it('drops one whose project the run cannot prove public', async () => {
    const dependencies = permissiveDependencies();
    vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings').mockResolvedValue({
      projectPublic: false,
      issuesPublic: false,
      mrsPublic: false,
    });

    expect(await starredProjectsOf([aStarredProject()], dependencies)).toEqual([]);
  });

  it('drops one whose group the run cannot prove visible', async () => {
    const dependencies = permissiveDependencies();
    vi.spyOn(dependencies.groupInfoClient, 'isGroupVisible').mockResolvedValue({
      isVisible: false,
      reason: 'Group restricts access by IP range',
    });

    expect(await starredProjectsOf([aStarredProject()], dependencies)).toEqual([]);
  });

  // These narrow the verdict to the raw facts, so a classifier that answered wrongly withholds the star.
  it.each([
    ['the project is not public', { visibility: 'private' }],
    ['its group is not public', { group: { id: 'gid://gitlab/Group/1', fullPath: 'closed-group', visibility: 'private' } }], // prettier-ignore
  ])('drops one the raw facts say %s', async (_case, overrides) => {
    expect(await starredProjectsOf([aStarredProject(overrides)])).toEqual([]);
  });

  const cleaning: string[] = [];

  afterEach(async () => {
    await Promise.all(cleaning.splice(0).map((path) => rm(path, { recursive: true, force: true })));
  });

  interface Stars {
    readonly starred: number;
    readonly shared: number;
  }

  const starring = ({ starred: count, shared }: Stars) => {
    const starred = openProjects(count, 'starred');

    return { ...WORLD, projects: [...WORLD.projects, ...starred], collaborators: [{ username: 'ada-okoro', starred }], starred: starred.slice(0, shared) }; // prettier-ignore
  };

  const lookups = ({ documents, urls }: { documents: readonly string[]; urls: readonly string[] }) => ({
    byId: documents.filter((document) => document.includes('query projectDetailsGid(')).length,
    byPath: documents.filter((document) => document.includes('query projectDetails(')).length,
    routes: urls.filter((url) => url.includes('/api/v4/projects/')).length,
  });

  /** `extract` seeds its usernames off what the run has already written, so there is no way in but the disk. */
  const processorOver = async (stars: Stars) => {
    const outputPath = await mkdtemp(join(tmpdir(), 'rebased-stars-'));
    cleaning.push(outputPath);

    const mergeRequests = {
      publicMergeRequests: [
        { authorUsername: 'ada-okoro', reviewerUsernames: [], commitCounts: [], commentCounts: [] },
      ],
    };
    await Promise.all([
      writeFile(join(outputPath, 'reviewed_merge_requests.json'), JSON.stringify(mergeRequests)),
      writeFile(join(outputPath, 'authored_merge_requests.json'), JSON.stringify({ publicMergeRequests: [] })),
      writeFile(join(outputPath, 'issues.json'), JSON.stringify({ publicIssues: [] })),
      writeFile(join(outputPath, 'epics.json'), JSON.stringify({ publicEpics: [] })),
    ]);

    const requests = askedFor(gitlabDouble({}, starring(stars)));
    const dependencies = liveDependencies(requests.transport, {
      outputPath,
      instanceUrl: WORLD.instanceUrl,
      username: WORLD.username,
    });

    return {
      processor: new TestableUserDetailsETLProcessor(dependencies),
      asked: vi.spyOn(dependencies.client, 'fetchGql'),
      requests,
    };
  };

  /** The published files say who the reader worked with, not who they are, and every list is taken against theirs. */
  it('asks for the reader’s own profile, which no record it reads need name', async () => {
    const { processor } = await processorOver({ starred: 1, shared: 1 });

    const { usernames } = await processor.runExtract();

    expect([...usernames]).toContain(WORLD.username);
  });

  /** A profile query carries ten star connections and one cursor, so none of them can be walked from there. */
  describe('one who stars more than a page holds', () => {
    const STARS = PAGE_SIZE + 50;

    const extractOver = async (count: number) => {
      const { processor, asked } = await processorOver({ starred: count, shared: 0 });
      return { collaborators: (await processor.runExtract()).collaborators, asked };
    };

    it('walks on for the pages the profile query could not carry', async () => {
      const { collaborators } = await extractOver(STARS);

      expect(collaborators[0].starred).toHaveLength(STARS);
    });

    it('spends one request on the profiles and one on each page past the first', async () => {
      const { asked } = await extractOver(STARS);

      expect(asked).toHaveBeenCalledTimes(2);
    });

    // The trade: the walk is never paid for by the account that does not need it.
    it('spends nothing more where the first page was the whole of it', async () => {
      const { collaborators, asked } = await extractOver(PAGE_SIZE);

      expect(collaborators[0].starred).toHaveLength(PAGE_SIZE);
      expect(asked).toHaveBeenCalledTimes(1);
    });
  });

  /** Every star costs a verdict and every verdict a project lookup, which is the most this run spends. */
  describe('the project lookups its stars cost', () => {
    const STARS = 25;

    it('asks for the projects by the batch rather than one at a time', async () => {
      const { processor, requests } = await processorOver({ starred: STARS, shared: STARS });

      await processor.runExtractAndTransform();

      expect(lookups(requests)).toEqual({ byId: 3, byPath: 0, routes: STARS });
    });

    it('publishes the same stars as it would have one at a time', async () => {
      const { processor } = await processorOver({ starred: STARS, shared: STARS });

      const { users } = await processor.runExtractAndTransform();

      expect(users[0].starredProjects).toHaveLength(STARS);
    });
  });

  // The panel draws the overlap and nothing else, so a star the reader has not starred cannot reach a cell.
  describe('one the reader has not starred too', () => {
    const shared = aStarredProject({ id: 'gid://gitlab/Project/1', name: 'Shared', fullPath: 'open-group/shared' });
    const theirs = aStarredProject({ id: 'gid://gitlab/Project/2', name: 'Theirs', fullPath: 'open-group/theirs' });
    const mine = aStarredProject({ id: 'gid://gitlab/Project/3', name: 'Mine', fullPath: 'open-group/mine' });

    it('is not published, where the one they both starred is', async () => {
      const published = await publishedStars([theReader([shared, mine]), aUser({ starredProjects: onePage([shared, theirs]) })]); // prettier-ignore

      expect(published.get('collaborator')).toEqual([{ name: 'Shared', fullPath: 'open-group/shared' }]);
    });

    // The reader's own list is the panel's columns, and the one reading list on the page that is theirs.
    it('leaves the reader’s own stars whole', async () => {
      const published = await publishedStars([
        theReader([shared, mine]),
        aUser({ starredProjects: onePage([shared]) }),
      ]);

      expect(published.get(testConfig().username)).toEqual([
        { name: 'Shared', fullPath: 'open-group/shared' },
        { name: 'Mine', fullPath: 'open-group/mine' },
      ]);
    });

    it('names nothing of it, no more than of a star it dropped', async () => {
      const { users } = await processorFor([theReader([]), aUser({ starredProjects: onePage([theirs]) })]);

      expect(collectStrings(users).join('\n')).not.toContain('Theirs');
      expect(collectStrings(users).join('\n')).not.toContain('open-group/theirs');
    });

    // An empty panel is also what a reader who starred nothing gets, so the run says which of the two this was.
    it('is every star there is, where no profile came back for the reader at all', async () => {
      const dependencies = permissiveDependencies();
      const warned = vi.spyOn(dependencies.logger, 'warning');

      const { users } = await processorFor([aUser({ starredProjects: onePage([shared]) })], dependencies);

      expect(users[0].starredProjects).toEqual([]);
      expect(warned).toHaveBeenCalled();
    });

    it('costs no lookup, where the five they both starred cost five', async () => {
      const { processor, requests } = await processorOver({ starred: 25, shared: 5 });

      await processor.runExtractAndTransform();

      expect(lookups(requests)).toEqual({ byId: 1, byPath: 0, routes: 5 });
    });

    it('costs nothing at all for a reader who has starred nothing', async () => {
      const { processor, requests } = await processorOver({ starred: 25, shared: 0 });

      await processor.runExtractAndTransform();

      expect(lookups(requests)).toEqual({ byId: 0, byPath: 0, routes: 0 });
    });
  });

  it('names nothing of a star it dropped', async () => {
    const dropped = [aStarredProject({ name: 'Acquisition Q4', fullPath: 'closed-group/acquisition', visibility: 'private' })]; // prettier-ignore
    const { users } = await processorFor([theReader(dropped), aUser({ starredProjects: onePage(dropped) })]);

    expect(collectStrings(users).join('\n')).not.toContain('Acquisition Q4');
    expect(collectStrings(users).join('\n')).not.toContain('closed-group/acquisition');
  });
});
